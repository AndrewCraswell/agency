import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import { memoryRecords } from "./memoryRecords.ts"

testRecordStore("memoryRecords", async () => memoryRecords())
