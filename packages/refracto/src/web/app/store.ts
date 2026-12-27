import { configureStore } from "@reduxjs/toolkit"
import { setupListeners } from "@reduxjs/toolkit/query"
import { reviewApi } from "../shared/api/reviewApi.ts"
import { signInApi } from "../shared/api/signInApi.ts"

export function createStore() {
  const store = configureStore({
    reducer: { [reviewApi.reducerPath]: reviewApi.reducer, [signInApi.reducerPath]: signInApi.reducer },
    middleware: (getDefault) => getDefault().concat(reviewApi.middleware, signInApi.middleware)
  })

  setupListeners(store.dispatch)

  return store
}
