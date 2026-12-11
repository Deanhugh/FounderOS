/** JSON-schema helpers. Every object is closed so OpenAI strict mode accepts it. */
export const S = {
  str: { type: 'string' } as const,
  num: { type: 'number' } as const,
  int: { type: 'integer' } as const,
  bool: { type: 'boolean' } as const,
  arr(items: Record<string, unknown>) {
    return { type: 'array', items };
  },
  obj(props: Record<string, unknown>) {
    return {
      type: 'object',
      properties: props,
      required: Object.keys(props),
      additionalProperties: false,
    };
  },
  enum(...values: string[]) {
    return { type: 'string', enum: values };
  },
};
