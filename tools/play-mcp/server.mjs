// Play Console MCP server (stdio). Tools wrap console.mjs. Add new Console tasks as new tools here.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { addTesters, joinLink, listTesters, removeTesters, status } from './console.mjs';

const server = new McpServer({ name: 'play-console', version: '0.1.0' });

const reply = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const run = (fn) => async (args) => {
  try {
    return reply(await fn(args));
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: String(e.message ?? e) }] };
  }
};

const listName = z.string().optional().describe('Email list name (default "Testers")');

server.registerTool(
  'play_status',
  { description: 'Check that Chrome is reachable and signed in to the Play Console for Mall Mogul.', inputSchema: {} },
  run(() => status()),
);

server.registerTool(
  'play_list_testers',
  {
    description: 'List the email addresses on the Internal testing tester list, and all lists with their sizes.',
    inputSchema: { list: listName },
  },
  run(({ list }) => listTesters(list)),
);

server.registerTool(
  'play_add_testers',
  {
    description:
      'Add Gmail/Google-account addresses to the Internal testing tester list and save. Idempotent: addresses already on the list are skipped. The list is shared across the developer account.',
    inputSchema: { emails: z.array(z.string()).min(1).describe('Email addresses to add'), list: listName },
  },
  run(({ emails, list }) => addTesters(emails, list)),
);

server.registerTool(
  'play_remove_testers',
  {
    description: 'Remove addresses from the Internal testing tester list and save. A list cannot be left empty.',
    inputSchema: { emails: z.array(z.string()).min(1).describe('Email addresses to remove'), list: listName },
  },
  run(({ emails, list }) => removeTesters(emails, list)),
);

server.registerTool(
  'play_join_link',
  { description: 'The opt-in link testers open (while signed in with their Google account) to install the Internal testing build.', inputSchema: {} },
  run(() => joinLink()),
);

await server.connect(new StdioServerTransport());
