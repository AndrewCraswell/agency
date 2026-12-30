import { BRANCH, testBranchFiles } from "../contract-tests/branchFilesContract.ts"
import { memoryBranchFiles } from "./memoryBranchFiles.ts"

testBranchFiles("memoryBranchFiles", async () => memoryBranchFiles(BRANCH).files)
