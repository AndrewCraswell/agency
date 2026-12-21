import { defineMain } from "@repo/storybook-config/main"
import { isFunction, isString } from "es-toolkit"

export default defineMain({
  stories: ["../app/**/*.stories.@(ts|tsx)"],
  viteFinal(config) {
    config.resolve ??= {}
    config.resolve.dedupe = [...(config.resolve.dedupe ?? []), "react", "react-dom"]
    config.plugins = config.plugins?.flat().filter((plugin) => {
      if (!plugin || isFunction(plugin) || !isString(plugin.name)) {
        return true
      }

      return plugin.name !== "prerender" && !plugin.name.startsWith("react-router")
    })

    return config
  }
})
