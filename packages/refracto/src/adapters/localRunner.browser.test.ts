import { testCaptureRunner } from "../contract-tests/captureRunnerContract.ts"
import { localRunner } from "./localRunner.ts"

testCaptureRunner("localRunner", localRunner({ workersPerBrowser: 2 }))
