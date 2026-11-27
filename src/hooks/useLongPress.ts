import { useCallback, useRef, useState, TouchEvent, MouseEvent } from 'react';

interface UseLongPressOptions {
    isPreventDefault?: boolean;
    delay?: number;
}

export const useLongPress = (
    onLongPress: (e: TouchEvent | MouseEvent) => void,
    onClick: (e: TouchEvent | MouseEvent) => void,
    { isPreventDefault = true, delay = 500 }: UseLongPressOptions = {}
) => {
    const [longPressTriggered, setLongPressTriggered] = useState(false);
    const timeout = useRef<NodeJS.Timeout>();
    const target = useRef<EventTarget>();

    const start = useCallback(
        (event: TouchEvent | MouseEvent) => {
            if (isPreventDefault && event.target) {
                target.current = event.target;
            }
            setLongPressTriggered(false);
            timeout.current = setTimeout(() => {
                onLongPress(event);
                setLongPressTriggered(true);
            }, delay);
        },
        [onLongPress, delay, isPreventDefault]
    );

    const clear = useCallback(
        (event: TouchEvent | MouseEvent, shouldTriggerClick = true) => {
            // If timeout exists, we clear it (cancelling the long press)
            if (timeout.current) {
                clearTimeout(timeout.current);
            }

            // If we haven't triggered a long press and shouldTriggerClick is true, fire onClick
            if (shouldTriggerClick && !longPressTriggered) {
                onClick(event);
            }

            setLongPressTriggered(false);
            timeout.current = undefined;
            target.current = undefined;
        },
        [onClick, longPressTriggered]
    );

    return {
        onMouseDown: (e: MouseEvent) => start(e),
        onTouchStart: (e: TouchEvent) => start(e),
        onMouseUp: (e: MouseEvent) => clear(e),
        onMouseLeave: (e: MouseEvent) => clear(e, false),
        onTouchEnd: (e: TouchEvent) => clear(e),
    };
};
