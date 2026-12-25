import { IncomingMessage, ServerResponse } from "node:http"
import { Socket } from "node:net"
import type { HttpApiHandler } from "../api/http"

export type CompositeHandler = HttpApiHandler & { handlers: readonly HttpApiHandler[] }

export async function invoke(handler: HttpApiHandler, method: string, url: string) {
  const socket = new Socket()

  try {
    const request = new IncomingMessage(socket)
    request.method = method
    request.url = url

    return await handler(request, new ServerResponse(request))
  } finally {
    socket.destroy()
  }
}

export async function executeRoute(request: Request, handler: HttpApiHandler) {
  const url = new URL(request.url)
  const handled = await invoke(handler, request.method, url.pathname + url.search)

  return new Response(JSON.stringify({ handled }))
}
