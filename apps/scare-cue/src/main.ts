import './styles.css';
import { installPaperTheme } from 'haunt-kit';
import { createServices, mountApp } from './app';

// The paper theme of the kit and the twelve pictures of vellum, painted one at a time after the first frame (parchment-everywhere PE1).
void installPaperTheme(document);

const root = document.getElementById('app');
if (root) mountApp(root, createServices());
