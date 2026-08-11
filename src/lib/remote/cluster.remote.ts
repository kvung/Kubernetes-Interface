import { query } from '$app/server';
import * as cluster from '$server/cluster';

export const clusterOverview = query(() => cluster.clusterOverview());

export const listClusterEvents = query(() => cluster.listClusterEvents());
