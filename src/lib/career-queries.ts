import { queryOptions } from "@tanstack/react-query";
import { listCareers, listDeletedCareers, getCareerDeleteSummary, listClubs, getCareerData, getStartingSquadOffer, getPlayerHistory, listSeasonSummaries } from "./career.functions";
import { getImportBatch, listImports } from "./import.functions";
import { listYouthPlayers } from "./youth.functions";
import { getTactic } from "./tactics.functions";
import {
  searchMarketPlayers,
  listLeagues,
  listTransferTargets,
  type MarketSearchInput,
} from "./market.functions";

/** Keeps tab switches instant instead of refetching everything on every mount. */
const FRESH = 1000 * 60 * 2;
const KEEP = 1000 * 60 * 30;

export const careersQuery = () =>
  queryOptions({
    queryKey: ["careers"],
    queryFn: () => listCareers(),
    staleTime: FRESH,
    gcTime: KEEP,
  });

/** Careers in "Recently deleted"; refreshed together with the career list. */
export const deletedCareersQuery = () =>
  queryOptions({
    queryKey: ["careers", "deleted"],
    queryFn: () => listDeletedCareers(),
    staleTime: FRESH,
    gcTime: KEEP,
  });

/** What a career holds, asked for when its delete confirmation opens. */
export const careerDeleteSummaryQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["careers", "delete-summary", careerId],
    queryFn: () => getCareerDeleteSummary({ data: { careerId } }),
    staleTime: 0,
  });

/** Clubs a career can start from; the list rarely changes. */
export const clubsQuery = () =>
  queryOptions({
    queryKey: ["clubs"],
    queryFn: () => listClubs(),
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60,
  });

/** The starting squad an empty career can load; asked for only while it has no players. */
export const startingSquadOfferQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["starting-squad-offer", careerId],
    queryFn: () => getStartingSquadOffer({ data: { careerId } }),
    staleTime: 1000 * 60 * 60,
  });

export const careerDataQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["career", careerId],
    queryFn: () => getCareerData({ data: { careerId } }),
    staleTime: FRESH,
    gcTime: KEEP,
  });

/** The saved lineup ("Standard") for a season; shares its cache with Tactics. */
export const savedLineupQuery = (careerId: string, seasonId: string | null) =>
  queryOptions({
    queryKey: ["tactic", careerId, seasonId, "Standard"],
    queryFn: () => getTactic({ data: { careerId, seasonId, name: "Standard" } }),
  });

export const playerHistoryQuery = (careerId: string, playerId: string) =>
  queryOptions({
    queryKey: ["player-history", careerId, playerId],
    queryFn: () => getPlayerHistory({ data: { careerId, playerId } }),
    staleTime: FRESH,
    gcTime: KEEP,
  });

export const seasonSummariesQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["season-summaries", careerId],
    queryFn: () => listSeasonSummaries({ data: { careerId } }),
    staleTime: FRESH,
    gcTime: KEEP,
  });

export const importsQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["imports", careerId],
    queryFn: () => listImports({ data: { careerId } }),
    staleTime: FRESH,
    gcTime: KEEP,
  });

/** The unsaved round of photos; polled while the server is still reading. */
export const importBatchQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["import-batch", careerId],
    queryFn: () => getImportBatch({ data: { careerId } }),
    staleTime: 0,
    gcTime: KEEP,
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      query.state.data?.photos.some((photo) => photo.state === "reading") ? 3000 : false,
  });

export const marketSearchQuery = (filters: MarketSearchInput) =>
  queryOptions({
    queryKey: ["market-search", filters],
    queryFn: () => searchMarketPlayers({ data: filters }),
    placeholderData: (previous) => previous,
    staleTime: FRESH,
    gcTime: KEEP,
  });

export const leaguesQuery = () =>
  queryOptions({
    queryKey: ["fc-leagues"],
    queryFn: () => listLeagues(),
    staleTime: 1000 * 60 * 60,
    gcTime: 1000 * 60 * 60,
  });

export const targetsQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["transfer-targets", careerId],
    queryFn: () => listTransferTargets({ data: { careerId } }),
    staleTime: FRESH,
    gcTime: KEEP,
  });

export const youthQuery = (careerId: string) =>
  queryOptions({
    queryKey: ["youth", careerId],
    queryFn: () => listYouthPlayers({ data: { careerId } }),
    staleTime: FRESH,
    gcTime: KEEP,
  });
