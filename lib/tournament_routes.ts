// Decode at the [tournament] route boundary. Components and API helpers receive the original name.
export function tournamentNameFromParam(segment: string) {
    return decodeURIComponent(segment);
}

export function tournamentPath(name: string) {
    return `/tournaments/${encodeURIComponent(name)}`;
}

export function tournamentManagementPath(name: string) {
    return `/tournament-management/${encodeURIComponent(name)}`;
}
