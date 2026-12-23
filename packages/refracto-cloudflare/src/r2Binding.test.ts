import { testObjectStore } from "@repo/refracto/contract-tests/objectStoreContract"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { r2Binding } from "./r2Binding.ts"

testObjectStore("r2Binding", async () => r2Binding(memoryBucket()))
