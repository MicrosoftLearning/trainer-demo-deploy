const domutils = require("patched-domutils");
const {
  isTag,
  isCDATA,
  isText,
  isComment,
  isDocument,
  hasChildren,
} = require("domhandler");

module.exports = {
  ...domutils,
  isTag,
  isCDATA,
  isText,
  isComment,
  isDocument,
  hasChildren,
};
