import { configureStore } from "@reduxjs/toolkit"
import { setupListeners } from "@reduxjs/toolkit/query"
import { reviewApi } from "../shared/api/reviewApi.ts"

export function createStore() {
  const store = configureStore({
    reducer: { [reviewApi.reducerPath]: reviewApi.reducer },
    middleware: (getDefault) => getDefault().concat(reviewApi.middleware)
  })

  setupListeners(store.dispatch)

  return store
}
