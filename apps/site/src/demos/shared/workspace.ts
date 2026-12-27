/** The one workspace a demo is in, and the person using it. */
export type Workspace = { name: string; person: string; email: string }

export const BRAMBLEWOOD: Workspace = { name: 'Bramblewood', person: 'Thomas Frank', email: 'thomas@bramblewood.example' }
export const PERSONAL: Workspace = { name: 'Thomas Frank', person: 'Thomas Frank', email: 'thomas@example.com' }
