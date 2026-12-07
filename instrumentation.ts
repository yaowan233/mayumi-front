export async function register() {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
        await import('./app/sentry.server.config');
    }

    if (process.env.NEXT_RUNTIME === 'edge') {
        await import('./app/sentry.edge.config');
    }
}
