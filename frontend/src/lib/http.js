const API_BASE_URL = import.meta?.env?.VITE_API_URL || 'http://localhost:4000';

function getAuthHeaders() {
  const token = localStorage.getItem('authToken');
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function httpGet(path) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: `GET ${path} failed: ${res.status}` }));
    throw new Error(error.message || `GET ${path} failed: ${res.status}`);
  }
  return res.json();
}

export async function httpPost(path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: `POST ${path} failed: ${res.status}` }));
    throw new Error(error.message || `POST ${path} failed: ${res.status}`);
  }
  return res.json();
}

export async function httpPut(path, body) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PUT',
    credentials: 'include',
    headers: getAuthHeaders(),
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: `PUT ${path} failed: ${res.status}` }));
    throw new Error(error.message || `PUT ${path} failed: ${res.status}`);
  }
  return res.json();
}

export async function httpDelete(path) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: `DELETE ${path} failed: ${res.status}` }));
    throw new Error(error.message || `DELETE ${path} failed: ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}


