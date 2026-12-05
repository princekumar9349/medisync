import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useKeyboardTop } from '../utils/useKeyboardVisible';

/**
 * Keeps a bottom input bar visible: above the floating tab bar normally, and
 * above the keyboard while typing. The overlap is measured, so it works whether
 * or not Android resizes the window for the keyboard.
 */
export default function ChatLayout({ children }) {
  const tabBarHeight = useBottomTabBarHeight();
  const keyboardTop = useKeyboardTop();
  const ref = useRef(null);
  const [overlap, setOverlap] = useState(0);

  useEffect(() => {
    if (keyboardTop === null) { setOverlap(0); return; }
    ref.current?.measureInWindow((x, y, width, height) => {
      setOverlap(Math.max(0, y + height - keyboardTop));
    });
  }, [keyboardTop]);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ flex: 1, paddingBottom: keyboardTop === null ? tabBarHeight : overlap }}
    >
      {children}
    </View>
  );
}
