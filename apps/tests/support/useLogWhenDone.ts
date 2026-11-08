import {useEffect, useRef} from 'react';

// Logs `message` once `done` is first true, after the commit that shows it:
// what a screen has finished, such as loading its images, which the
// screenshot tests wait for (an `until` step).
export function useLogWhenDone(message: string, done: boolean) {
  const logged = useRef(false);
  useEffect(() => {
    if (done && !logged.current) {
      logged.current = true;
      console.log(message);
    }
  }, [message, done]);
}
