const {getDefaultConfig} = require('@react-native/metro-config');
const {withRouter} = require('@react-native-gtk/router/metro');

module.exports = withRouter(getDefaultConfig(__dirname));
