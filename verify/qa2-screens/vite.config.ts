import base from '../../vite.config'
export default { ...base, server: { hmr: false, watch: { ignored: ['**'] } } }
