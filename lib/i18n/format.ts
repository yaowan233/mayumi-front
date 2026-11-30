export function formatMessage(message: string, ...values: unknown[]): string {
    return message.replace(/\{(\d+)\}/g, (placeholder, index) =>
        Number(index) < values.length ? String(values[Number(index)]) : placeholder);
}
