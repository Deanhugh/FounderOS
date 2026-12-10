'use client';

/**
 * The Excalidraw canvas. Loaded only in the browser (next/dynamic, ssr: false,
 * from BoardEditor), because Excalidraw needs window and canvas APIs.
 * Everything that touches the Excalidraw package lives here.
 */
import '@excalidraw/excalidraw/index.css';
import { useEffect, useRef } from 'react';
import { CaptureUpdateAction, Excalidraw, getSceneVersion, restoreElements } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI, BinaryFiles, AppState } from '@excalidraw/excalidraw/types';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { BoardElement, BoardScene } from '@/lib/boards/format';
import { applyOps, summarizeScene, validateOps, type BoardSummary, type RejectedOp } from '@/lib/boards/ops';

export type SceneSnapshot = { elements: BoardElement[]; appState: Record<string, unknown>; files: BoardScene['files'] };

export type CanvasHandle = {
  /** Elements, appState and files as they are now (deleted elements included, as Excalidraw saves them). */
  snapshot(): SceneSnapshot;
  summary(): BoardSummary;
  /** Validate and apply agent operations as one undoable step. */
  apply(rawOps: unknown): { applied: number; rejected: RejectedOp[] };
  /** Replace the whole scene (reload from disk). Not added to undo history. */
  replace(scene: BoardScene): void;
};

type Props = {
  scene: BoardScene;
  onReady: (handle: CanvasHandle) => void;
  /** Called on every change with a version that only moves when the drawing or its images change. */
  onChange: (contentVersion: string) => void;
  theme: 'light' | 'dark';
};

export default function ExcalidrawCanvas({ scene, onReady, onChange, theme }: Props) {
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    return () => {
      apiRef.current = null;
    };
  }, []);

  const handleApi = (api: ExcalidrawImperativeAPI) => {
    apiRef.current = api;
    const handle: CanvasHandle = {
      snapshot() {
        return {
          elements: api.getSceneElementsIncludingDeleted() as unknown as BoardElement[],
          appState: api.getAppState() as unknown as Record<string, unknown>,
          files: api.getFiles() as unknown as BoardScene['files'],
        };
      },
      summary() {
        return summarizeScene(api.getSceneElements() as unknown as BoardElement[]);
      },
      apply(rawOps) {
        const current = api.getSceneElementsIncludingDeleted() as unknown as BoardElement[];
        const { ops, rejected } = validateOps(rawOps, current);
        if (ops.length === 0) return { applied: 0, rejected };
        const result = applyOps(current, ops);
        const restored = restoreElements(result.elements as unknown as ExcalidrawElement[], null, { refreshDimensions: true, repairBindings: true });
        api.updateScene({ elements: restored, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
        const created = new Set(result.created);
        const focus = restored.filter((e) => created.has(e.id));
        if (focus.length) api.scrollToContent(focus, { fitToContent: true, animate: true });
        return { applied: ops.length, rejected };
      },
      replace(next) {
        api.updateScene({
          elements: restoreElements(next.elements as unknown as ExcalidrawElement[], null),
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        const files = Object.values(next.files ?? {});
        if (files.length) api.addFiles(files as unknown as Parameters<ExcalidrawImperativeAPI['addFiles']>[0]);
        api.history.clear();
      },
    };
    onReady(handle);
  };

  return (
    <Excalidraw
      excalidrawAPI={handleApi}
      theme={theme}
      initialData={{
        elements: scene.elements as unknown as ExcalidrawElement[],
        appState: scene.appState as unknown as Partial<AppState>,
        files: scene.files as unknown as BinaryFiles,
        scrollToContent: true,
      }}
      onChange={(elements, _appState, files) => {
        onChangeRef.current(getSceneVersion(elements) + ':' + Object.keys(files).length);
      }}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, saveAsImage: true, export: false } }}
    />
  );
}
