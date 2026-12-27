/** For services that say no by throwing, when which no it was decides what comes next. */
export const attempted = <Answer>(answer: Promise<Answer>) => answer.catch((error: Error) => error)
