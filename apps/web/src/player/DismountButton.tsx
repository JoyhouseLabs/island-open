import { dismount, useRidingBird } from "./birdMount";
import { wildBirdNames } from "../birds/store";

export default function DismountButton() {
  const bird = useRidingBird();
  return bird && <button type="button" className="dismount-button" onClick={dismount}>
    <small>骑着{wildBirdNames[bird]}</small>下来
  </button>;
}
