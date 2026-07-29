export function createEvent() {
  const listeners = [];
  return {
    listeners,
    addListener(fn, ...args) {
      listeners.push({ fn, args });
    },
    removeListener(fn) {
      const index = listeners.findIndex(listener => listener.fn === fn);
      if (index >= 0) {
        listeners.splice(index, 1);
      }
    },
    hasListener(fn) {
      return listeners.some(listener => listener.fn === fn);
    },
    trigger(...args) {
      return listeners.map(listener => listener.fn(...args));
    }
  };
}

function createStorageArea(initial = {}) {
  const data = { ...initial };
  return {
    QUOTA_BYTES: 5_000_000,
    QUOTA_BYTES_PER_ITEM: 100_000,
    data,
    get(defaults, callback) {
      if (typeof defaults === 'string') {
        callback({ [defaults]: data[defaults] });
        return;
      }
      if (Array.isArray(defaults)) {
        callback(Object.fromEntries(defaults.map(key => [key, data[key]])));
        return;
      }
      const result = { ...defaults };
      for (const key of Object.keys(defaults || {})) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          result[key] = data[key];
        }
      }
      callback(result);
    },
    set(values, callback = () => {}) {
      Object.assign(data, values);
      callback();
    },
    remove(keys, callback = () => {}) {
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        delete data[key];
      }
      callback();
    },
    getBytesInUse(_keys, callback) {
      callback(JSON.stringify(data).length);
    }
  };
}

export function createChromeMock(initialStorage = {}) {
  const local = createStorageArea(initialStorage.local || initialStorage);
  const sync = createStorageArea(initialStorage.sync || {});

  return {
    runtime: {
      lastError: null,
      onMessage: createEvent(),
      onStartup: createEvent(),
      getManifest: () => ({ version: 'test' })
    },
    storage: {
      local,
      sync,
      onChanged: createEvent()
    },
    webRequest: {
      ResourceType: {
        MAIN_FRAME: 'main_frame',
        SUB_FRAME: 'sub_frame',
        STYLESHEET: 'stylesheet',
        SCRIPT: 'script',
        IMAGE: 'image',
        FONT: 'font',
        OBJECT: 'object',
        XMLHTTPREQUEST: 'xmlhttprequest',
        MEDIA: 'media',
        OTHER: 'other'
      },
      onBeforeRequest: createEvent()
    },
    webNavigation: {
      onHistoryStateUpdated: createEvent()
    },
    browserAction: {
      iconCalls: [],
      badgeTextCalls: [],
      badgeBackgroundColorCalls: [],
      badgeTextColorCalls: [],
      setIcon(data, callback = () => {}) {
        this.iconCalls.push(data);
        callback();
      },
      setBadgeText(data) {
        this.badgeTextCalls.push(data);
      },
      setBadgeBackgroundColor(data) {
        this.badgeBackgroundColorCalls.push(data);
      },
      setBadgeTextColor(data) {
        this.badgeTextColorCalls.push(data);
      }
    },
    tabs: {
      updateCalls: [],
      update(tabId, data) {
        this.updateCalls.push({ tabId, data });
      }
    },
    notifications: {
      createCalls: [],
      create(data) {
        this.createCalls.push(data);
      }
    }
  };
}
