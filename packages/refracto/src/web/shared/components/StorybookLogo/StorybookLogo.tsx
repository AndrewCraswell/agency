import { tokens } from "@fluentui/react-components"

const PINK = "#ff4785"

export interface StorybookLogoProps {
  size?: number
  /** Takes the color of the text, such as in a menu item that is turned off. */
  isMuted?: boolean
}

export function StorybookLogo({ size = 20, isMuted = false }: StorybookLogoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path
        fill={isMuted ? "currentColor" : PINK}
        d="M3.195 29.552 2.201 3.08a1.61 1.61 0 0 1 1.51-1.67L26.229.003a1.61 1.61 0 0 1 1.713 1.61v28.846a1.61 1.61 0 0 1-1.685 1.61l-21.523-.966a1.61 1.61 0 0 1-1.539-1.55Z"
      />
      <path
        fill={tokens.colorNeutralBackground1}
        d="m24.458.114-3.099.194-.151 3.634a.24.24 0 0 0 .386.202l1.412-1.071 1.192.939a.24.24 0 0 0 .39-.197l-.13-3.701Zm-2.412 12.171c-.567.441-4.793.742-4.793.114.09-2.394-.982-2.499-1.577-2.499-.566 0-1.518.171-1.518 1.454 0 1.306 1.392 2.044 3.026 2.91 2.321 1.23 5.13 2.719 5.13 6.466 0 3.59-2.917 5.574-6.638 5.574-3.84 0-7.197-1.554-6.818-6.94.15-.633 5.032-.483 5.032 0-.06 2.222.446 2.876 1.726 2.876.983 0 1.429-.542 1.429-1.453 0-1.38-1.45-2.195-3.119-3.132-2.26-1.268-4.919-2.761-4.919-6.187 0-3.42 2.352-5.7 6.55-5.7 4.197 0 6.49 2.245 6.49 6.517Z"
      />
    </svg>
  )
}
