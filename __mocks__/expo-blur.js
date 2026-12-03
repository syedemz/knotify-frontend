/**
 * Manual Jest mock for expo-blur.
 *
 * BlurView is a native module that cannot run in the Jest/Node environment.
 * Replaced with a plain View that forwards all props so test assertions on
 * testID, children, and accessibility labels work as expected.
 */
const React = require('react');
const { View } = require('react-native');

function BlurView({ children, testID, ...rest }) {
  return React.createElement(View, { testID: testID ?? 'blur-view', ...rest }, children);
}

module.exports = { BlurView };
