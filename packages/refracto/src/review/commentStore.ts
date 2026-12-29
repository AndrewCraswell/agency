import type { RunRecord } from "../contracts/runRecord.ts"
import type { CommentPlace, Conversation, Shot } from "./model.ts"
import type { ConversationChange, MessageChange, NewConversation, NewMessage } from "./source.ts"

/** The run that people talk about. */
export interface DiscussedRun {
  record: Pick<RunRecord, "branch" | "id" | "pullRequest" | "startedAt" | "title">
  /** The notes of its reviews. People can answer them like everything else. */
  notes: readonly Conversation[]
  /** Returns null when the run has nothing to show there. */
  findShot(this: void, place: Pick<CommentPlace, "changeId" | "shotId">): Promise<Shot | null>
  /** Names the story at a place, such as "Dialog default". Returns null when the run doesn't have it. */
  nameStory(this: void, place: Pick<CommentPlace, "changeId">): Promise<string | null>
}

/** Keeps what people say about the runs of one project, for the person who is looking. */
export interface CommentStore {
  /**
   * Everything that people said about a run, with its notes. What is still open from earlier runs of the same pull request
   * comes along, so that another push doesn't lose it.
   */
  list(run: DiscussedRun): Promise<readonly Conversation[]>
  /** Returns the ID of the new conversation. */
  start(run: DiscussedRun, conversation: NewConversation): Promise<string>
  update(run: DiscussedRun, conversationId: string, change: ConversationChange): Promise<void>
  /** Adds a message, and opens the conversation again if someone had resolved it. */
  addMessage(run: DiscussedRun, conversationId: string, message: NewMessage): Promise<void>
  updateMessage(run: DiscussedRun, conversationId: string, messageId: string, change: MessageChange): Promise<void>
}
