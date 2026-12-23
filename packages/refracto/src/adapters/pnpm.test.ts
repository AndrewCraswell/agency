import { testPackageManager } from "../contract-tests/packageManagerContract.ts"
import { pnpm } from "./pnpm.ts"

testPackageManager("pnpm", pnpm())
