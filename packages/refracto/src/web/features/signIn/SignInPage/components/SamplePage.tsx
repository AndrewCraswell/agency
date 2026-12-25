import {
  Body1,
  Body1Strong,
  Button,
  Caption1,
  Card,
  Divider,
  mergeClasses,
  Subtitle1,
  Subtitle2,
  Title1
} from "@fluentui/react-components"
import { useSamplePageStyles } from "./SamplePage.styles.ts"

export interface SamplePageProps {
  /** Show the page after the change. */
  isChanged?: boolean
}

const LINKS = ["Flights", "My trips", "Check in"]
const CHOSEN_DAY = "Thu 14"

const DAYS = [
  { day: "Tue 12", price: 702 },
  { day: "Wed 13", price: 688 },
  { day: CHOSEN_DAY, price: 588 },
  { day: "Fri 15", price: 731 },
  { day: "Sat 16", price: 790 },
  { day: "Sun 17", price: 655 }
]

export const FLIGHTS = [
  { leaves: "10:25", arrives: "14:00", duration: "10 h 35 min", stops: "Direct", price: 648 },
  { leaves: "11:50", arrives: "15:30", duration: "10 h 40 min", stops: "Direct", price: 731 },
  { leaves: "13:05", arrives: "16:35", duration: "10 h 30 min", stops: "Direct", price: 694 },
  { leaves: "14:40", arrives: "20:55", duration: "13 h 15 min", stops: "1 stop", price: 588 },
  { leaves: "16:20", arrives: "20:05", duration: "10 h 45 min", stops: "Direct", price: 709 },
  { leaves: "17:45", arrives: "21:20", duration: "10 h 35 min", stops: "Direct", price: 662 },
  { leaves: "19:10", arrives: "22:50", duration: "10 h 40 min", stops: "Direct", price: 745 }
]

/** A made-up page that Refracto could check. Nobody can use it: it is a picture. */
export function SamplePage({ isChanged = false }: SamplePageProps) {
  const classes = useSamplePageStyles()

  return (
    <div className={classes.page}>
      <div className={classes.top}>
        <div className={classes.menu}>
          <Subtitle2 className={classes.grow}>Contoso Air</Subtitle2>
          {LINKS.map((name) => (
            <Body1 key={name}>{name}</Body1>
          ))}
        </div>
        <div className={classes.words}>
          <Title1>Seattle to Tokyo</Title1>
          <Body1>Thursday 14 January, 1 adult</Body1>
        </div>
        <div className={classes.days}>
          {DAYS.map(({ day, price }) => (
            <div key={day} className={mergeClasses(classes.day, day === CHOSEN_DAY && classes.chosenDay)}>
              <Caption1>{day}</Caption1>
              <Body1Strong>${price}</Body1Strong>
            </div>
          ))}
        </div>
      </div>
      <div className={classes.flights}>
        {FLIGHTS.map(({ leaves, arrives, duration, stops, price }) => (
          <Card key={leaves} className={classes.flight}>
            <span className={classes.stop}>
              <Subtitle1>{leaves}</Subtitle1>
              <Caption1>SEA</Caption1>
            </span>
            <span className={classes.trip}>
              <Caption1 align="center">{duration}</Caption1>
              <Divider className={classes.line} />
              <Caption1 align="center">{stops}</Caption1>
            </span>
            <span className={classes.stop}>
              <Subtitle1>{arrives}</Subtitle1>
              <Caption1>HND</Caption1>
            </span>
            <Subtitle1 className={classes.price}>${price}</Subtitle1>
            <Button tabIndex={-1} appearance={isChanged ? "primary" : "secondary"}>
              Select
            </Button>
          </Card>
        ))}
      </div>
    </div>
  )
}
