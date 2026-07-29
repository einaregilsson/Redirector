import { describe, it, expect } from 'vitest';
import { loadBackground } from './helpers/load-background.js';

function rule(overrides = {}) {
  return {
    description: 'background test rule',
    exampleUrl: 'https://source.example/path',
    includePattern: 'https://source.example/*',
    excludePattern: '',
    redirectUrl: 'https://target.example/$1',
    patternType: 'W',
    processMatches: 'noProcessing',
    disabled: false,
    appliesTo: ['main_frame'],
    ...overrides
  };
}

describe('background integration helpers', () => {
  it('creates webRequest filters from supported request types only', () => {
    const context = loadBackground();

    const filter = context.createFilter([
      rule({ appliesTo: ['script', 'imageset', 'main_frame'] }),
      rule({ appliesTo: ['script'] })
    ]);

    expect(filter).toEqual({
      urls: ['https://*/*', 'http://*/*'],
      types: ['main_frame', 'script']
    });
  });

  it('partitions redirects by request type and compiles Redirect instances', () => {
    const context = loadBackground();

    const partitioned = context.createPartitionedRedirects([
      rule({ appliesTo: ['main_frame', 'script'] }),
      rule({ includePattern: 'https://cdn.example/*', appliesTo: ['script'] })
    ]);

    expect(Object.keys(partitioned).sort()).toEqual(['main_frame', 'script']);
    expect(partitioned.main_frame).toHaveLength(1);
    expect(partitioned.script).toHaveLength(2);
    expect(partitioned.script[0].getMatch('https://source.example/app.js').redirectTo)
      .toBe('https://target.example/app.js');
  });

  it('redirects matching GET requests', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([rule()]);

    expect(context.checkRedirects({
      method: 'GET',
      type: 'main_frame',
      url: 'https://source.example/path'
    })).toEqual({ redirectUrl: 'https://target.example/path' });
  });

  it('does not redirect non-GET requests', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([rule()]);

    expect(context.checkRedirects({
      method: 'POST',
      type: 'main_frame',
      url: 'https://source.example/path'
    })).toEqual({});
  });

  it('does not redirect unsupported or unpartitioned resource types', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([rule({ appliesTo: ['main_frame'] })]);

    expect(context.checkRedirects({
      method: 'GET',
      type: 'xmlhttprequest',
      url: 'https://source.example/path'
    })).toEqual({});
  });

  it('does not redirect disabled rules', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([rule({ disabled: true })]);

    expect(context.checkRedirects({
      method: 'GET',
      type: 'main_frame',
      url: 'https://source.example/path'
    })).toEqual({});
  });

  it('does not redirect excluded requests', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([
      rule({ excludePattern: 'https://source.example/private/*' })
    ]);

    expect(context.checkRedirects({
      method: 'GET',
      type: 'main_frame',
      url: 'https://source.example/private/page'
    })).toEqual({});
  });

  it('prevents immediate redirects to URLs that were just produced', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([rule()]);

    expect(context.checkRedirects({
      method: 'GET',
      type: 'main_frame',
      url: 'https://source.example/path'
    })).toEqual({ redirectUrl: 'https://target.example/path' });

    expect(context.checkRedirects({
      method: 'GET',
      type: 'main_frame',
      url: 'https://target.example/path'
    })).toEqual({});
  });

  it('prevents repeated redirect loops for the same source URL', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([rule()]);
    const details = {
      method: 'GET',
      type: 'main_frame',
      url: 'https://source.example/path'
    };

    expect(context.checkRedirects(details)).toEqual({ redirectUrl: 'https://target.example/path' });
    expect(context.checkRedirects(details)).toEqual({ redirectUrl: 'https://target.example/path' });
    expect(context.checkRedirects(details)).toEqual({});
  });

  it('updates the tab for historyState redirects', () => {
    const context = loadBackground();
    context.partitionedRedirects = context.createPartitionedRedirects([
      rule({ appliesTo: ['history'] })
    ]);

    context.checkHistoryStateRedirects({
      tabId: 7,
      url: 'https://source.example/history-page'
    });

    expect(context.chrome.tabs.updateCalls).toEqual([
      { tabId: 7, data: { url: 'https://target.example/history-page' } }
    ]);
  });

  it('setUpRedirectListener registers webRequest and history listeners from mocked storage', () => {
    const storedRule = rule({ appliesTo: ['main_frame', 'history'] });
    const context = loadBackground({ storage: { local: { redirects: [storedRule] } } });

    context.setUpRedirectListener();

    expect(context.chrome.webRequest.onBeforeRequest.listeners).toHaveLength(1);
    expect(context.chrome.webRequest.onBeforeRequest.listeners[0].args[0]).toEqual({
      urls: ['https://*/*', 'http://*/*'],
      types: ['main_frame']
    });
    expect(context.chrome.webRequest.onBeforeRequest.listeners[0].args[1]).toEqual(['blocking']);
    expect(context.chrome.webNavigation.onHistoryStateUpdated.listeners).toHaveLength(1);
  });
});
