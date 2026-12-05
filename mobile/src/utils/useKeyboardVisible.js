import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Returns the keyboard's top edge (screen Y) while it is open, otherwise null. */
export function useKeyboardTop() {
  const [top, setTop] = useState(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => setTop(e.endCoordinates.screenY));
    const hide = Keyboard.addListener(hideEvent, () => setTop(null));
    return () => { show.remove(); hide.remove(); };
  }, []);

  return top;
}
