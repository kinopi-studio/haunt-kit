import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server';

// stdout carries the protocol and nothing else. Messages for people go to stderr.
const server = createServer();
await server.connect(new StdioServerTransport());
console.error('haunt-kit MCP server ready on stdio');
