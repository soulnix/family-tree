import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDxd-ezg1EFMEY0178VO8IELy5XqNu7NFQ',
  authDomain: 'family-tree-440c8.firebaseapp.com',
  projectId: 'family-tree-440c8',
  storageBucket: 'family-tree-440c8.firebasestorage.app',
  messagingSenderId: '407585234634',
  appId: '1:407585234634:web:8757aa297b5dc4b7175e33',
  measurementId: 'G-B6TG659J99',
};

function createFirebaseAdapter(apiBaseUrl) {
  let auth;
  const baseUrl = String(apiBaseUrl || '').replace(/\/+$/, '');

  async function request(path, options, retry) {
    const settings = Object.assign({ method: 'GET', headers: {} }, options || {});
    const user = auth.currentUser;
    if (user) {
      settings.headers.Authorization = 'Bearer ' + await user.getIdToken(Boolean(retry));
    }
    if (settings.body && typeof settings.body !== 'string') {
      settings.headers['Content-Type'] = 'application/json';
      settings.body = JSON.stringify(settings.body);
    }

    let response;
    try {
      response = await fetch(baseUrl + path, settings);
    } catch (error) {
      const networkError = new Error('API_UNAVAILABLE');
      networkError.cause = error;
      throw networkError;
    }
    if (response.status === 401 && user && !retry) return request(path, options, true);

    if (response.status === 204) return null;
    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      if (response.ok) throw new Error('INVALID_API_RESPONSE');
    }
    if (!response.ok) {
      const code = payload && payload.error ? payload.error.code : 'API_REQUEST_FAILED';
      const error = new Error(code);
      error.status = response.status;
      throw error;
    }
    return payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
  }

  function get(path) {
    return request(path);
  }
  function send(path, method, body) {
    return request(path, { method: method, body: body });
  }

  return {
    async init() {
      if (!baseUrl) throw new Error('API_BASE_URL_MISSING');
      const app = initializeApp(firebaseConfig);
      auth = getAuth(app);

console.log('[Firebase diagnostic]', {
  appCreated: Boolean(app),
  authCreated: Boolean(auth),
  projectId: auth?.app?.options?.projectId
});

await auth.authStateReady();
console.log('[Firebase diagnostic] Auth initialization completed');
    },

    async listCastes() {
      return get('/api/castes');
    },

    async listGotras(casteId) {
      return get('/api/gotras?casteId=' + encodeURIComponent(Number(casteId)));
    },

    async listAllGotras() {
      return get('/api/gotras');
    },

    async listPeople(gotraId) {
      return get('/api/people?gotraId=' + encodeURIComponent(Number(gotraId)));
    },

    async listAllPeople() {
      return get('/api/people?all=true');
    },

    async listStats() {
      return get('/api/stats');
    },

    async listAudit() {
      return get('/api/audit');
    },

    async searchPeople(value) {
      return get('/api/people/search?q=' + encodeURIComponent(String(value || '').trim()));
    },

    async signIn(email, password) {
      let credential;
      if (!auth) {
  console.error('Firebase Auth was not initialized before login.');
  throw new Error('FIREBASE_AUTH_NOT_INITIALIZED');
}
      try {
        credential = await signInWithEmailAndPassword(auth, email, password)console.log('[Firebase login diagnostic]', {
  authExists: Boolean(auth),
  authHasApp: Boolean(auth?.app),
  projectId: auth?.app?.options?.projectId
});

credential = await signInWithEmailAndPassword(auth, email, password);
      } catch (error) {
  console.error('Firebase sign-in failed:', {
    code: error.code,
    message: error.message
  });

  throw new Error(error.code || 'INVALID_LOGIN');
}
      try {
        await credential.user.getIdToken(true);
        await get('/api/auth/me');
      } catch (error) {
        await signOut(auth);
        if (error.status === 403) throw new Error('ADMIN_REQUIRED');
        throw error;
      }
      return credential.user;
    },

    async signOut() {
      await signOut(auth);
    },

    async getSession() {
      if (!auth.currentUser) return null;
      try {
        await auth.currentUser.getIdToken(true);
        await get('/api/auth/me');
        return auth.currentUser;
      } catch (error) {
        if (error.status === 401 || error.status === 403) {
          await signOut(auth);
          return null;
        }
        throw error;
      }
    },

    async insertPerson(value) {
      return send('/api/people', 'POST', value);
    },

    async updatePerson(id, value) {
      return send('/api/people/' + encodeURIComponent(Number(id)), 'PUT', value);
    },

    async reassignChildren(oldFatherId, newFatherId) {
      return send('/api/people/reassign-children', 'POST', {
        old_father_id: Number(oldFatherId),
        new_father_id: newFatherId ? Number(newFatherId) : null,
      });
    },

    async deletePerson(id) {
      return send('/api/people/' + encodeURIComponent(Number(id)), 'DELETE');
    },

    async insertCaste(value) {
      return send('/api/castes', 'POST', value);
    },

    async insertGotra(value) {
      return send('/api/gotras', 'POST', value);
    },

    async deleteCaste(id) {
      return send('/api/castes/' + encodeURIComponent(Number(id)), 'DELETE');
    },

    async deleteGotra(id) {
      return send('/api/gotras/' + encodeURIComponent(Number(id)), 'DELETE');
    },
  };
}

export { createFirebaseAdapter };
