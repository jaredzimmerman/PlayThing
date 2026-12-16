// Harness server: the app config, with hot reload off. A file changing
// elsewhere in the tree during a run must not reload the page in the
// middle of the gesture matrix.
import base from '../../vite.config'

export default {
  ...base,
  server: { hmr: false, watch: { ignored: ['**'] } }
}
