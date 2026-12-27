import { createApp } from 'vue'
import App from './App.vue'
import { pinia } from './pinia'
import './styles/main.css'

createApp(App).use(pinia).mount('#app')
