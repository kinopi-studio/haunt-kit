import './styles.css';
import { createServices, mountApp } from './app';

const root = document.getElementById('app');
if (root) mountApp(root, createServices());
