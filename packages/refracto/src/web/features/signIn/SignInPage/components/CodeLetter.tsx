import { Body1, Body1Strong, Caption1Strong, Card, CardHeader, Divider, mergeClasses } from "@fluentui/react-components"
import { Logo } from "../../../../shared/components/Logo/Logo.tsx"
import { EMAIL_CODE } from "../../code.ts"
import { useCodeLetterStyles } from "./CodeLetter.styles.ts"

const DIGITS = Array.from({ length: EMAIL_CODE.length }, (_, index) => index)

/** What to look for in the inbox. */
export function CodeLetter() {
  const classes = useCodeLetterStyles()

  return (
    <Card size="large" className={classes.card}>
      <CardHeader
        image={
          <span className={classes.sender}>
            <Logo size={26} />
          </span>
        }
        header={<Body1Strong>Refracto</Body1Strong>}
        description={<Body1>Your sign-in code</Body1>}
        action={<Caption1Strong className={classes.now}>Now</Caption1Strong>}
      />
      <Divider />
      <div className={classes.body}>
        <div className={classes.digits}>
          {DIGITS.map((index) => (
            <span
              key={index}
              className={mergeClasses(classes.digit, index < EMAIL_CODE.length / 2 ? classes.early : classes.late)}
            />
          ))}
        </div>
        <Body1>It works for 10 minutes</Body1>
      </div>
    </Card>
  )
}
