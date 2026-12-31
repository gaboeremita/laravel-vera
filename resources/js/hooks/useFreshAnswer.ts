import { useState } from 'react';

interface Query {
	isFetching: boolean;
	isError: boolean;
}

interface FreshAnswer {
	isLoading: boolean;
	hasFailed: boolean;
}

/**
 * Whether the server has answered every query since the component opened, and
 * whether one of them failed. The cached copies shown until then can be old,
 * so an edit form waits for this before creating its draft. Reading the data
 * again later changes neither, so the form stays open.
 */
export default function useFreshAnswer(...queries: Query[]): FreshAnswer {
	const [stage, setStage] = useState<'opened' | 'asking' | 'loaded' | 'failed'>('opened');
	const isFetching = queries.some((query) => query.isFetching);

	if (stage === 'opened' && isFetching) setStage('asking');
	if (stage === 'asking' && !isFetching) setStage(queries.some((query) => query.isError) ? 'failed' : 'loaded');

	return { isLoading: stage === 'opened' || stage === 'asking', hasFailed: stage === 'failed' };
}
