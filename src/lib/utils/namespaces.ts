const SYSTEM_NAMESPACES = new Set(['default', 'kube-system', 'kube-public', 'kube-node-lease']);

export function isSystemNamespace(name: string): boolean {
	return SYSTEM_NAMESPACES.has(name);
}
