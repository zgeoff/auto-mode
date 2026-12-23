import { expect, test } from 'bun:test';
import { isReadTool } from './is-read-tool.ts';

test.each([
  'list_comments',
  'fetch_issue_comments',
  'get_pull_request_reviews',
  'getPullRequestComments',
  'get_merge_request',
  'list_push_events',
  'search_closed_issues',
  'browser_close',
  'tabs_create_mcp',
])('it knows that %s only reads or drives a local browser', (name) => {
  expect(isReadTool(name)).toBeTrue();
});

test.each([
  'create_comment',
  'get_or_create_label',
  'readAndDelete',
  'list_delete',
  'list_update_entry',
  'list_merge',
  'update_issue',
  'session_close',
])('it takes %s for a write', (name) => {
  expect(isReadTool(name)).toBeFalse();
});
