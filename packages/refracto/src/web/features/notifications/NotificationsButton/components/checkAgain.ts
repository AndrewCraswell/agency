/** Nothing tells an open page about news, so it asks once in a while. */
export const CHECK_AGAIN = { pollingInterval: 60_000, skipPollingIfUnfocused: true } as const
