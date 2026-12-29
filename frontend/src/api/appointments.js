const normalizeBaseUrl = (baseUrl) => {
  const trimmed = (baseUrl || '/api').trim().replace(/\/+$/, '');
  return trimmed || '/api';
};

async function requestEndpoint(baseUrl, path, { method = 'GET', body } = {}) {
  const root = normalizeBaseUrl(baseUrl);
  const url = `${root}${path}`;
  const startedAt = performance.now();

  const options = {
    method,
    headers: {
      Accept: 'application/json',
    },
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const durationMs = Math.round(performance.now() - startedAt);

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!response.ok) {
    const detail = data?.detail || data?.message || `HTTP ${response.status}`;
    const error = new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    error.status = response.status;
    error.payload = data;
    error.meta = { method, path, url, status: response.status, durationMs, requestBody: body ?? null, responseBody: data };
    throw error;
  }

  return {
    data,
    meta: {
      method,
      path,
      url,
      status: response.status,
      durationMs,
      requestBody: body ?? null,
      responseBody: data,
    },
  };
}

export function scheduleAppointment(baseUrl, { patient_name, reason, start_time }) {
  return requestEndpoint(baseUrl, '/schedule_appointment', {
    method: 'POST',
    body: { patient_name, reason, start_time },
  });
}

export function cancelAppointment(baseUrl, { patient_name, date, reason }) {
  return requestEndpoint(baseUrl, '/cancel_appointment', {
    method: 'POST',
    body: { patient_name, date, reason: reason || null },
  });
}

export function listAppointments(baseUrl, date) {
  return requestEndpoint(baseUrl, '/list_appointments', {
    method: 'POST',
    body: { date },
  });
}
