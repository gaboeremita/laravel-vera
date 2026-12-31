import { skipToken } from '@reduxjs/toolkit/query/react';
import { useProvidersQuery } from '../store/providers.ts';
import type { ProviderRoute, SavedProvider } from '../store/providers.ts';

const NO_PROVIDERS: SavedProvider[] = [];

/** The user's providers of one type, for a choice of model. The list is empty until they load, or while they aren't needed. */
export default function useSavedProviders(providerRoute: ProviderRoute, isNeeded = true): SavedProvider[] {
	const { data: providers = NO_PROVIDERS } = useProvidersQuery(isNeeded ? providerRoute : skipToken);

	return providers;
}
