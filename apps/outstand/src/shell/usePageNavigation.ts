import { useLocation, useNavigate } from "@tanstack/react-router"
import { useState, useEffect, useRef } from "react"
import { canonical, routeFor } from "../layout"
import { isOverlay } from "./PageOverlay"
import { readTarget, targetFor, type RecordLocation, type Navigate } from "./recordLocation"

export function usePageNavigation(requested: string) {
  const navigate = useNavigate()
  const id = canonical(requested)
  const search = useLocation({ select: (location) => location.search })
  const { target, invalid } = readTarget(id, search)
  const [previous, setPrevious] = useState("")
  const [panel, setPanel] = useState("")
  const [mediaId, selectMedia] = useState("")
  const [highlighted, highlight] = useState("")
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const trigger = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (isOverlay(id)) {
      return
    }

    const target = trigger.current

    if (!target) {
      return
    }

    const frame = requestAnimationFrame(() => {
      trigger.current = null

      const fallback = document.getElementById("workspace-content")

      if (target.isConnected && !target.matches(":disabled,[inert] *")) {
        target.focus({ preventScroll: true })
      }

      if (!target.isConnected || document.activeElement === document.body) {
        fallback?.focus({ preventScroll: true })
      }
    })

    return () => cancelAnimationFrame(frame)
  }, [id])

  function openAsset(id: string) {
    go("10.04")
    selectMedia(id)
  }

  function visit(destination: string, selection: RecordLocation | null | undefined = target, replace = false) {
    selectMedia("")
    highlight("")
    setPanel("")

    const next = targetFor(canonical(destination), selection)

    if (!isOverlay(id) && destination !== requested) {
      const active = document.activeElement
      trigger.current = isOverlay(destination) && active instanceof HTMLElement ? active : null
      setPrevious(id)
    }

    return navigate({ to: routeFor(destination), search: next ?? {}, replace })
  }

  const go: Navigate = (...args) => {
    void visit(...args)
  }

  function reveal(page: string, record: string) {
    go(page)
    highlight(record)
  }

  function rememberSearch(result: string) {
    setRecentSearches((items) => [result, ...items.filter((item) => item !== result)].slice(0, 12))
  }

  function back() {
    go("02.01")
  }

  function close() {
    setPanel("")

    if (id === "01.06") {
      go(previous || "01.03")
    }

    if (id === "04.02") {
      back()
    }
  }

  return {
    id,
    target,
    invalid,
    previous,
    panel,
    setPanel,
    mediaId,
    openAsset,
    visit,
    go,
    back,
    close,
    reveal,
    highlighted,
    recentSearches,
    rememberSearch
  }
}
