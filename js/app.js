/**
 * DDoS Cipriano's Lab v2.0
 * Plataforma educativa para simulación visual de ataques DDoS
 * Todos los datos son simulados - No genera tráfico real
 */
const App = {
  version: '2.0',
  state: {
    attack: {
      active: false,
      paused: false,
      type: null,
      bots: 50,
      intensity: 50,
      duration: 60,
      startTime: null,
      elapsed: 0,
      historyMaxTraffic: 0,
      detectionTime: null,
      mitigationTime: null,
      startAvailability: 100
    },
    metrics: {
      traffic: 1024,
      requests: 856,
      connections: 512,
      latency: 12,
      cpu: 24,
      memory: 4.2,
      availability: 100,
      network: 10
    },
    baselines: {
      traffic: 1024, requests: 856, connections: 512,
      latency: 12, cpu: 24, memory: 4.2,
      availability: 100, network: 10
    },
    mitigation: {
      firewall: false, rateLimiting: false,
      cdn: false, waf: false, loadBalancer: false
    },
    detection: { riskLevel: 'low', alerts: [] },
    events: [],
    requests: [],
    history: { timestamps: [], traffic: [], availability: [], cpu: [] },
    uptime: 0,
    presentation: { active: false, step: -1, timer: null }
  },

  charts: {},
  map: null,
  mapMarkers: [],
  mapLines: [],
  protocolData: { HTTP: 45, HTTPS: 35, UDP: 12, TCP: 8 },
  botLocations: [],
  intervalIds: [],
  requestInterval: null,
  eventInterval: null,
  metricInterval: null,

  init() {
    AOS.init({ duration: 800, once: false, mirror: true });
    this.initBotLocations();
    this.initCharts();
    this.initMap();
    this.startIntervals();
    this.updateUI();
    this.logEvent('system', 'DDoS Cipriano\'s Lab v' + this.version + ' iniciado');
    this.logEvent('system', 'Sistema de monitoreo activo - Todos los módulos operativos');

    // Cerrar navbar al hacer clic en un link (móvil)
    document.querySelectorAll('#navMenu .nav-link').forEach(link => {
      link.addEventListener('click', () => {
        const nav = document.getElementById('navMenu');
        const bsCollapse = bootstrap.Collapse.getInstance(nav);
        if (bsCollapse) bsCollapse.hide();
      });
    });
  },

  initBotLocations() {
    this.botLocations = [
      { lat: 55.7558, lng: 37.6176, country: 'Rusia', city: 'Moscú', bots: 0 },
      { lat: 39.9042, lng: 116.4074, country: 'China', city: 'Pekín', bots: 0 },
      { lat: 35.6762, lng: 139.6503, country: 'Japón', city: 'Tokio', bots: 0 },
      { lat: 37.5665, lng: 126.9780, country: 'Corea del Sur', city: 'Seúl', bots: 0 },
      { lat: 48.8566, lng: 2.3522, country: 'Francia', city: 'París', bots: 0 },
      { lat: 40.7128, lng: -74.0060, country: 'EE.UU.', city: 'Nueva York', bots: 0 },
      { lat: 34.0522, lng: -118.2437, country: 'EE.UU.', city: 'Los Ángeles', bots: 0 },
      { lat: -23.5505, lng: -46.6333, country: 'Brasil', city: 'São Paulo', bots: 0 },
      { lat: 19.0760, lng: 72.8777, country: 'India', city: 'Mumbai', bots: 0 },
      { lat: 51.5074, lng: -0.1278, country: 'Reino Unido', city: 'Londres', bots: 0 },
      { lat: 1.3521, lng: 103.8198, country: 'Singapur', city: 'Singapur', bots: 0 },
      { lat: 30.0444, lng: 31.2357, country: 'Egipto', city: 'El Cairo', bots: 0 }
    ];
  },

  startIntervals() {
    this.metricInterval = setInterval(() => this.updateMetrics(), 1000);
    this.requestInterval = setInterval(() => this.generateRequest(), 600);
    this.eventInterval = setInterval(() => this.generateEvent(), 2500);
    setInterval(() => { this.state.uptime++; this.updateUptime(); }, 1000);
    setInterval(() => this.updateRiskMeter(), 1500);
    setInterval(() => this.updateMapBots(), 2000);
  },

  // ============ MODULE 1: METRICS ============
  updateMetrics() {
    const s = this.state, m = s.metrics, b = s.baselines;
    const mitigationFactor = this.getMitigationFactor();
    let baseMult = 1, attackMult = 0;

    if (s.attack.active && !s.attack.paused) {
      s.attack.elapsed = (Date.now() - s.attack.startTime) / 1000;
      const intensityFactor = s.attack.intensity / 100;
      const botFactor = s.attack.bots / 50;
      attackMult = intensityFactor * botFactor * 3;
      baseMult = 1 + attackMult * (1 - mitigationFactor * 0.7);
      if (s.attack.elapsed > s.attack.duration) this.stopAttack();
      this.updateAttackTimer();
    }

    const noise = () => (Math.random() - 0.5) * 0.1;
    m.traffic = Math.round(b.traffic * (baseMult + noise()) * (1 + s.attack.elapsed / 120));
    m.requests = Math.round(b.requests * (baseMult + noise()));
    m.connections = Math.round(b.connections * (baseMult + noise() * 2));
    m.latency = Math.round(b.latency * (baseMult + noise()) + (s.attack.active ? attackMult * 20 : 0));
    m.cpu = Math.min(100, Math.round(b.cpu * (baseMult + noise()) + (s.attack.active ? attackMult * 15 : 0)));
    m.memory = Math.min(16, Math.round((b.memory + (s.attack.active ? attackMult * 3 : 0) + noise() * 2) * 10) / 10);

    if (s.attack.active && !s.attack.paused) {
      const availDrop = attackMult * 12 * (1 - mitigationFactor * 0.8);
      m.availability = Math.max(0, Math.round((b.availability - availDrop - s.attack.elapsed * 0.3) * 10) / 10);
    } else if (!s.attack.active) {
      m.availability = Math.min(100, m.availability + 2);
    }

    const cap = m.network;
    m.traffic = Math.min(m.traffic, cap * 1000);
    if (s.attack.active && !s.attack.paused && m.traffic > s.attack.historyMaxTraffic) {
      s.attack.historyMaxTraffic = m.traffic;
    }

    this.updateCharts(m);
    this.updateMetricCards(m);
    this.updateServiceStatus(m);
    this.detectAnomalies(m);
  },

  getMitigationFactor() {
    const m = this.state.mitigation;
    let count = 0;
    if (m.firewall) count++;
    if (m.rateLimiting) count++;
    if (m.cdn) count++;
    if (m.waf) count++;
    if (m.loadBalancer) count++;
    return count / 5;
  },

  updateMetricCards(m) {
    const vals = {
      traffic: { v: m.traffic, u: 'Mbps', bar: Math.min(100, m.traffic / 20), thresholds: [1500, 3000] },
      requests: { v: m.requests, u: 'req/s', bar: Math.min(100, m.requests / 15), thresholds: [1500, 3000] },
      connections: { v: m.connections, u: 'activas', bar: Math.min(100, m.connections / 10), thresholds: [1000, 2000] },
      latency: { v: m.latency, u: 'ms', bar: Math.min(100, m.latency * 3), thresholds: [30, 80] },
      cpu: { v: m.cpu, u: '%', bar: m.cpu, thresholds: [50, 80] },
      memory: { v: m.memory, u: 'GB', bar: (m.memory / 16) * 100, thresholds: [8, 12] },
      availability: { v: m.availability, u: '%', bar: m.availability, thresholds: [70, 30] },
      network: { v: m.network, u: 'Gbps', bar: (m.network / 10) * 100, thresholds: [7, 9] }
    };

    const statusLabels = { normal: 'Normal', warning: 'Advertencia', critical: 'Crítico' };
    const statusClasses = { normal: 'normal', warning: 'warning', critical: 'critical' };

    Object.keys(vals).forEach(key => {
      const d = vals[key];
      const el = document.getElementById('metric' + key.charAt(0).toUpperCase() + key.slice(1));
      const barEl = document.getElementById('bar' + key.charAt(0).toUpperCase() + key.slice(1));
      const statusEl = document.getElementById('status' + key.charAt(0).toUpperCase() + key.slice(1));
      const card = statusEl?.closest('.metric-card');
      if (!el) return;

      el.textContent = typeof d.v === 'number' && d.v > 1000 ? d.v.toLocaleString() : d.v;
      if (barEl) {
        let status = d.v >= d.thresholds[1] ? 'critical' : d.v >= d.thresholds[0] ? 'warning' : 'normal';
        barEl.style.width = Math.min(100, d.bar) + '%';
        barEl.className = 'metric-bar-fill ' + statusClasses[status];
        if (card) card.dataset.status = status;
        if (statusEl) statusEl.textContent = statusLabels[status];
      }
    });
  },

  // ============ CHARTS ============
  initCharts() {
    const ctx = document.getElementById('trafficChart');
    const pctx = document.getElementById('protocolChart');
    const mctx = document.getElementById('mitigationChart');
    const actx = document.getElementById('availabilityHistoryChart');

    const chartOpts = {
      responsive: true,
      maintainAspectRatio: true,
      animation: { duration: 300 },
      plugins: {
        legend: { labels: { color: '#8899b4', font: { size: 11 } } }
      }
    };

    // Traffic chart
    if (ctx) {
      this.charts.traffic = new Chart(ctx, {
        type: 'line',
        data: {
          labels: Array(60).fill(''),
          datasets: [
            { label: 'Tráfico (Mbps)', data: Array(60).fill(1024), borderColor: '#3b82f6', backgroundColor: 'rgba(59,130,246,0.1)', fill: true, tension: 0.4, pointRadius: 0 },
            { label: 'Línea base', data: Array(60).fill(1024), borderColor: '#22c55e', borderDash: [5,5], pointRadius: 0, borderWidth: 1 }
          ]
        },
        options: {
          ...chartOpts,
          scales: {
            x: { grid: { color: 'rgba(42,58,82,0.3)' }, ticks: { color: '#5a6a85', maxTicksLimit: 10 } },
            y: { grid: { color: 'rgba(42,58,82,0.3)' }, ticks: { color: '#5a6a85' }, beginAtZero: true }
          }
        }
      });
    }

    // Protocol chart
    if (pctx) {
      this.charts.protocol = new Chart(pctx, {
        type: 'doughnut',
        data: {
          labels: ['HTTP', 'HTTPS', 'UDP', 'TCP'],
          datasets: [{
            data: [45, 35, 12, 8],
            backgroundColor: ['#3b82f6', '#22c55e', '#eab308', '#ef4444'],
            borderWidth: 0
          }]
        },
        options: {
          ...chartOpts,
          cutout: '65%',
          plugins: { ...chartOpts.plugins, legend: { position: 'bottom', labels: { color: '#8899b4', font: { size: 11 } } } }
        }
      });
    }

    // Mitigation chart
    if (mctx) {
      this.charts.mitigation = new Chart(mctx, {
        type: 'bar',
        data: {
          labels: ['Tráfico', 'Latencia', 'CPU', 'Memoria'],
          datasets: [
            { label: 'Antes', data: [100, 100, 100, 100], backgroundColor: '#ef4444', borderRadius: 4 },
            { label: 'Después', data: [100, 100, 100, 100], backgroundColor: '#22c55e', borderRadius: 4 }
          ]
        },
        options: {
          ...chartOpts,
          scales: {
            x: { grid: { color: 'rgba(42,58,82,0.3)' }, ticks: { color: '#5a6a85' } },
            y: { grid: { color: 'rgba(42,58,82,0.3)' }, ticks: { color: '#5a6a85' }, beginAtZero: true, max: 100 }
          },
          plugins: { ...chartOpts.plugins, legend: { position: 'top', labels: { color: '#8899b4', font: { size: 11 } } } }
        }
      });
    }

    // Availability history
    if (actx) {
      this.charts.availability = new Chart(actx, {
        type: 'line',
        data: {
          labels: Array(60).fill(''),
          datasets: [{
            label: 'Disponibilidad %',
            data: Array(60).fill(100),
            borderColor: '#22c55e',
            backgroundColor: 'rgba(34,197,94,0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0
          }]
        },
        options: {
          ...chartOpts,
          scales: {
            x: { grid: { color: 'rgba(42,58,82,0.3)' }, ticks: { color: '#5a6a85', maxTicksLimit: 10 } },
            y: { grid: { color: 'rgba(42,58,82,0.3)' }, ticks: { color: '#5a6a85' }, min: 0, max: 100 }
          }
        }
      });
    }
  },

  updateCharts(m) {
    if (this.charts.traffic) {
      const data = this.charts.traffic.data.datasets[0].data;
      data.push(m.traffic);
      if (data.length > 60) data.shift();
      this.charts.traffic.update('none');
    }
    if (this.charts.availability) {
      const data = this.charts.availability.data.datasets[0].data;
      data.push(m.availability);
      if (data.length > 60) data.shift();
      this.charts.availability.update('none');
    }
    if (this.charts.protocol && this.state.attack.active) {
      const p = this.charts.protocol.data.datasets[0].data;
      const attackRatio = Math.min(0.4, this.state.attack.elapsed / 200);
      p[2] = Math.round(12 + attackRatio * 40);
      p[0] = Math.round(45 - attackRatio * 20);
      p[1] = Math.round(35 - attackRatio * 15);
      p[3] = Math.round(8 + attackRatio * 5);
      this.charts.protocol.update('none');
    }
    if (this.charts.mitigation && this.state.attack.active) {
      const ds = this.charts.mitigation.data.datasets;
      const mf = this.getMitigationFactor();
      const d = this.charts.mitigation.data.datasets[0].data;
      if (this.state.attack.active) {
        const am = this.state.attack.intensity / 100 * this.state.attack.bots / 100;
        d[0] = Math.min(100, Math.round(am * 80));
        d[1] = Math.min(100, Math.round(am * 60));
        d[2] = Math.min(100, Math.round(am * 50));
        d[3] = Math.min(100, Math.round(am * 40));
        const d2 = ds[1].data;
        d2[0] = Math.max(10, Math.round(d[0] * (1 - mf * 0.8)));
        d2[1] = Math.max(10, Math.round(d[1] * (1 - mf * 0.7)));
        d2[2] = Math.max(10, Math.round(d[2] * (1 - mf * 0.6)));
        d2[3] = Math.max(10, Math.round(d[3] * (1 - mf * 0.5)));
      }
      this.charts.mitigation.update('none');
    }
  },

  // ============ MODULE 2: ATTACK SIMULATOR ============
  selectAttack(type) {
    if (this.state.attack.active) return;
    document.querySelectorAll('.btn-attack-type').forEach(b => b.classList.remove('selected'));
    document.querySelector(`[data-attack="${type}"]`)?.classList.add('selected');
    this.state.attack.type = type;

    const info = {
      'http-flood': { desc: 'Inunda el servidor con solicitudes HTTP legítimas pero excesivas, agotando los recursos de la capa de aplicación.', volume: 'Alto', vector: 'Capa 7 (Aplicación)' },
      'syn-flood': { desc: 'Explota el handshake TCP enviando paquetes SYN sin completar la conexión, agotando la tabla de conexiones del servidor.', volume: 'Medio-Alto', vector: 'Capa 4 (Transporte)' },
      'udp-flood': { desc: 'Inunda el servidor con paquetes UDP en puertos aleatorios, forzando al servidor a verificar cada paquete y agotando recursos.', volume: 'Muy Alto', vector: 'Capa 4 (Transporte)' }
    };
    const at = info[type];
    document.getElementById('attackInfo').innerHTML = `<p>${at.desc}</p><p><strong>Volumen:</strong> ${at.volume} | <strong>Vector:</strong> ${at.vector}</p>`;
    this.logEvent('info', 'Ataque seleccionado: ' + type.toUpperCase());
  },

  updateBotCount(v) {
    this.state.attack.bots = parseInt(v);
    document.getElementById('botCount').textContent = v;
  },
  updateIntensity(v) {
    this.state.attack.intensity = parseInt(v);
    document.getElementById('intensityCount').textContent = v;
  },
  updateDuration(v) {
    this.state.attack.duration = parseInt(v);
    document.getElementById('durationCount').textContent = v;
  },

  startAttack() {
    if (!this.state.attack.type) { this.logEvent('warning', 'Selecciona un tipo de ataque primero'); return; }
    if (this.state.attack.active) return;

    this.state.attack.active = true;
    this.state.attack.paused = false;
    this.state.attack.startTime = Date.now();
    this.state.attack.elapsed = 0;
    this.state.attack.historyMaxTraffic = 0;
    this.state.attack.detectionTime = null;
    this.state.attack.mitigationTime = null;
    this.state.attack.startAvailability = 100;

    document.getElementById('btnStartAttack').disabled = true;
    document.getElementById('btnPauseAttack').disabled = false;
    document.getElementById('simStatus').innerHTML = '<i class="bi bi-play-circle"></i> Atacando';
    document.getElementById('simStatus').className = 'badge bg-danger';
    document.getElementById('attackProgressContainer').style.display = 'block';

    this.distributeBots();
    this.logEvent('alert', '⚠ ATAQUE ' + this.state.attack.type.toUpperCase() + ' INICIADO — ' + this.state.attack.bots + ' bots simulados');

    if (this.state.presentation.active) {
      this.presentationStep(2);
    }
  },

  pauseAttack() {
    if (!this.state.attack.active) return;
    this.state.attack.paused = !this.state.attack.paused;
    if (this.state.attack.paused) {
      document.getElementById('btnPauseAttack').innerHTML = '<i class="bi bi-play-fill"></i> Reanudar';
      document.getElementById('simStatus').innerHTML = '<i class="bi bi-pause-circle"></i> Pausado';
      document.getElementById('simStatus').className = 'badge bg-warning text-dark';
      this.logEvent('warning', 'Ataque pausado');
    } else {
      document.getElementById('btnPauseAttack').innerHTML = '<i class="bi bi-pause-fill"></i> Pausar';
      document.getElementById('simStatus').innerHTML = '<i class="bi bi-play-circle"></i> Atacando';
      document.getElementById('simStatus').className = 'badge bg-danger';
      this.logEvent('warning', 'Ataque reanudado');
      this.state.attack.startTime = Date.now() - this.state.attack.elapsed * 1000;
    }
  },

  stopAttack() {
    this.state.attack.active = false;
    this.state.attack.paused = false;
    document.getElementById('btnStartAttack').disabled = false;
    document.getElementById('btnPauseAttack').disabled = true;
    document.getElementById('btnPauseAttack').innerHTML = '<i class="bi bi-pause-fill"></i> Pausar';
    document.getElementById('simStatus').innerHTML = '<i class="bi bi-pause-circle"></i> Inactivo';
    document.getElementById('simStatus').className = 'badge bg-dark';
    document.getElementById('attackProgressContainer').style.display = 'none';

    this.logEvent('alert', '🛑 Ataque finalizado. Duración: ' + Math.round(this.state.attack.elapsed) + 's');
    this.generateReport();
    this.clearBotDistribution();

    if (this.state.presentation.active) {
      this.presentationStep(5);
    }
  },

  resetAttack() {
    this.stopAttack();
    if (this.state.attack.paused) {
      this.state.attack.paused = false;
      document.getElementById('btnPauseAttack').disabled = true;
      document.getElementById('btnPauseAttack').innerHTML = '<i class="bi bi-pause-fill"></i> Pausar';
    }
    this.state.metrics = { ...this.state.baselines };
    this.state.attack.historyMaxTraffic = 0;
    this.state.attack.detectionTime = null;
    this.state.attack.mitigationTime = null;
    this.state.detection.alerts = [];
    this.state.detection.riskLevel = 'low';
    this.clearBotDistribution();
    this.updateMetricCards(this.state.metrics);
    document.getElementById('attackInfo').innerHTML = '<p class="text-muted">Selecciona un tipo de ataque y configura los parámetros para iniciar la simulación.</p>';
    document.querySelectorAll('.btn-attack-type').forEach(b => b.classList.remove('selected'));
    this.state.attack.type = null;
    this.logEvent('system', 'Sistema reiniciado a estado normal');
    this.updateAttackStats(0, 0, 0);
  },

  randomAttack() {
    const types = ['http-flood', 'syn-flood', 'udp-flood'];
    const type = types[Math.floor(Math.random() * 3)];
    document.getElementById('botSlider').value = Math.floor(Math.random() * 400 + 100);
    document.getElementById('intensitySlider').value = Math.floor(Math.random() * 60 + 40);
    document.getElementById('durationSlider').value = Math.floor(Math.random() * 120 + 30);
    this.updateBotCount(document.getElementById('botSlider').value);
    this.updateIntensity(document.getElementById('intensitySlider').value);
    this.updateDuration(document.getElementById('durationSlider').value);
    this.selectAttack(type);
    this.logEvent('info', 'Ataque aleatorio configurado: ' + type + ' (' + this.state.attack.bots + ' bots)');
    setTimeout(() => this.startAttack(), 500);
  },

  updateAttackTimer() {
    const elapsed = Math.round(this.state.attack.elapsed);
    const total = this.state.attack.duration;
    document.getElementById('attackTimer').textContent = elapsed + 's / ' + total + 's';
    document.getElementById('attackProgressBar').style.width = Math.min(100, (elapsed / total) * 100) + '%';
  },

  updateAttackStats(volume, packets, bots) {
    document.getElementById('statVolume').textContent = volume + ' Mbps';
    document.getElementById('statPackets').textContent = packets + ' p/s';
    document.getElementById('statBots').textContent = bots;
  },

  // ============ MODULE 3: ATTACK IMPACT ============
  updateServiceStatus(m) {
    const service = document.getElementById('simulatedService');
    const indicator = document.getElementById('serviceStatusIndicator');
    const availBadge = document.getElementById('availabilityBadge');
    const availFill = document.getElementById('availFill');
    const respTime = document.getElementById('responseTime');
    const httpStatus = document.getElementById('httpStatus');
    const msg = document.getElementById('serviceMessage');
    const modules = document.querySelectorAll('.service-module .mod-status');

    const avail = m.availability;

    // Availability bar
    availFill.style.width = avail + '%';
    if (avail >= 70) {
      availFill.style.background = 'linear-gradient(90deg, #22c55e, #16a34a)';
      availBadge.className = 'availability-badge high';
      availBadge.textContent = 'Disponibilidad: ' + avail + '% - Operacional';
    } else if (avail >= 30) {
      availFill.style.background = 'linear-gradient(90deg, #eab308, #d97706)';
      availBadge.className = 'availability-badge medium';
      availBadge.textContent = 'Disponibilidad: ' + avail + '% - Degradado';
    } else {
      availFill.style.background = 'linear-gradient(90deg, #ef4444, #dc2626)';
      availBadge.className = 'availability-badge low';
      availBadge.textContent = 'Disponibilidad: ' + avail + '% - Fuera de Servicio';
    }

    // Service status
    if (avail > 90) {
      service.className = 'simulated-service';
      indicator.innerHTML = '<span class="status-dot status-ok"></span> Operacional';
      msg.textContent = 'Bienvenido a la plataforma. Todos los sistemas operan con normalidad.';
      respTime.textContent = Math.round(15 + Math.random() * 30) + 'ms';
      httpStatus.textContent = '200 OK';
      httpStatus.className = 'text-success';
      modules.forEach(m => { m.textContent = 'OK'; m.className = 'mod-status ok'; });
    } else if (avail > 50) {
      service.className = 'simulated-service';
      indicator.innerHTML = '<span class="status-dot status-warn"></span> Degradado';
      msg.textContent = '⚠ La plataforma está experimentando lentitud debido a alta demanda.';
      respTime.textContent = Math.round(500 + Math.random() * 1500) + 'ms';
      httpStatus.textContent = '200 OK (lento)';
      httpStatus.className = 'text-warning';
      modules.forEach((m, i) => { m.textContent = i < 2 ? 'OK' : 'Lento'; m.className = i < 2 ? 'mod-status ok' : 'mod-status warn'; });
    } else if (avail > 10) {
      service.className = 'simulated-service';
      indicator.innerHTML = '<span class="status-dot status-down"></span> Crítico';
      const errors = ['503 Service Unavailable', '504 Gateway Timeout', 'Connection Timeout'];
      msg.textContent = '🚨 La plataforma está siendo afectada por un ataque. Algunos servicios no responden.';
      respTime.textContent = '>5000ms';
      httpStatus.textContent = errors[Math.floor(Math.random() * errors.length)];
      httpStatus.className = 'text-danger';
      modules.forEach(m => { m.textContent = 'Error'; m.className = 'mod-status down'; });
    } else {
      service.className = 'simulated-service service-critical';
      indicator.innerHTML = '<span class="status-dot status-down"></span> No Disponible';
      msg.textContent = 'Servicio temporalmente no disponible. Estamos trabajando para restaurar el servicio.';
      respTime.textContent = '—';
      httpStatus.textContent = '503 Service Unavailable';
      httpStatus.className = 'text-danger';
      modules.forEach(m => { m.textContent = 'Caído'; m.className = 'mod-status down'; });
    }
  },

  // ============ MODULE 4: EVENT CONSOLE ============
  logEvent(level, message) {
    const levels = { info: 'INFO', warning: 'WARNING', alert: 'ALERT', critical: 'CRITICAL', system: 'SYSTEM' };
    const prefix = levels[level] || 'INFO';
    const ts = new Date().toLocaleTimeString();
    this.state.events.push({ level, message, ts });
    if (this.state.events.length > 200) this.state.events.shift();

    const consoleBody = document.getElementById('consoleBody');
    if (!consoleBody) return;
    const line = document.createElement('div');
    line.className = 'console-line ' + level;
    line.innerHTML = '<span class="console-ts">[' + prefix + ']</span> ' + message;
    consoleBody.appendChild(line);
    consoleBody.scrollTop = consoleBody.scrollHeight;
    document.getElementById('eventCount').textContent = this.state.events.length + ' eventos';
  },

  generateEvent() {
    if (this.state.attack.active && !this.state.attack.paused) {
      const events = [
        { level: 'warning', msg: 'Incremento anormal de tráfico detectado' },
        { level: 'warning', msg: 'Latencia del servidor en aumento' },
        { level: 'alert', msg: 'Posible DDoS detectado - Múltiples orígenes' },
        { level: 'alert', msg: 'Conexiones simultáneas excediendo umbral seguro' },
        { level: 'critical', msg: 'Servidor saturado - Tiempo de respuesta crítico' },
        { level: 'critical', msg: 'Pérdida de paquetes detectada' }
      ];
      const ev = events[Math.floor(Math.random() * events.length)];
      this.logEvent(ev.level, ev.msg);
    } else {
      const events = [
        { level: 'info', msg: 'Cliente conectado desde IP ' + this.randomIP() },
        { level: 'info', msg: 'Solicitud HTTP procesada correctamente' },
        { level: 'info', msg: 'Caché CDN entregando contenido estático' },
        { level: 'info', msg: 'Balanceador distribuyendo carga normal' }
      ];
      if (Math.random() < 0.3) {
        this.logEvent(events[Math.floor(Math.random() * events.length)].level, events[Math.floor(Math.random() * events.length)].msg);
      }
    }
    document.getElementById('consoleTime').textContent = new Date().toLocaleTimeString();
  },

  clearEvents() {
    document.getElementById('consoleBody').innerHTML = '';
    this.state.events = [];
    document.getElementById('eventCount').textContent = '0 eventos';
  },

  // ============ MODULE 5: REQUEST VIEWER ============
  generateRequest() {
    const s = this.state;
    const countries = ['Rusia', 'China', 'EE.UU.', 'Brasil', 'India', 'Reino Unido', 'Alemania', 'Francia', 'Japón', 'Corea del Sur', 'Singapur', 'Canadá', 'Australia', 'Países Bajos'];
    const methods = ['GET', 'POST', 'PUT', 'DELETE', 'HEAD'];
    const legitPaths = ['/index.html', '/api/users', '/api/data', '/css/style.css', '/js/app.js', '/images/logo.png', '/login', '/dashboard', '/about', '/contact'];
    const attackPaths = ['/index.html', '/index.html', '/index.html', '/api/data', '/api/data', '/login', '/wp-admin', '/xmlrpc.php', '/config.php', '/.env'];

    const isMalicious = s.attack.active && !s.attack.paused && Math.random() < 0.6 + s.attack.intensity / 200;
    const method = methods[Math.floor(Math.random() * (isMalicious ? 2 : methods.length))];
    const paths = isMalicious ? attackPaths : legitPaths;
    const path = paths[Math.floor(Math.random() * paths.length)];
    const country = countries[Math.floor(Math.random() * countries.length)];
    const ip = isMalicious ? this.randomMaliciousIP() : this.randomLegitIP();

    let status, statusText;
    if (isMalicious) {
      const codes = [503, 504, 0, 500, 403, 502];
      const texts = ['Service Unavailable', 'Gateway Timeout', 'Connection Timeout', 'Internal Server Error', 'Forbidden', 'Bad Gateway'];
      const idx = Math.floor(Math.random() * codes.length);
      status = codes[idx];
      statusText = texts[idx];
    } else {
      const codes = [200, 200, 200, 200, 201, 301, 304, 404];
      const texts = ['OK', 'OK', 'OK', 'OK', 'Created', 'Moved', 'Not Modified', 'Not Found'];
      const idx = Math.floor(Math.random() * codes.length);
      status = codes[idx];
      statusText = texts[idx];
    }

    const ipDisplay = status === 0 ? ip + ' (Timeout)' : ip;
    const statusDisplay = status === 0 ? 'Timeout' : status + ' ' + statusText;
    const typeClass = isMalicious ? 'malicious' : 'legit';

    s.requests.unshift({
      ip: ipDisplay, country, method, path, status: statusDisplay, isMalicious, type: isMalicious ? 'Malicioso' : 'Legítimo'
    });
    if (s.requests.length > 100) s.requests.pop();

    const tbody = document.getElementById('requestTableBody');
    if (tbody) {
      // Only show last 50
      const display = s.requests.slice(0, 50);
      tbody.innerHTML = display.map(r => `<tr class="${r.isMalicious ? 'malicious' : 'legit'}"><td>${r.ip}</td><td>${r.country}</td><td>${r.method}</td><td>${r.path}</td><td>${r.status}</td><td>${r.type}</td><td><span class="badge bg-${r.isMalicious ? 'danger' : 'success'}">${r.isMalicious ? '🚫' : '✓'}</span></td></tr>`).join('');
    }

    // Update counts
    const legit = s.requests.filter(r => !r.isMalicious).length;
    const malicious = s.requests.filter(r => r.isMalicious).length;
    const total = s.requests.length;
    document.getElementById('requestCount').textContent = total + ' peticiones';
    document.getElementById('legitCount').textContent = legit;
    document.getElementById('maliciousCount').textContent = malicious;
    const legitPct = total > 0 ? (legit / total) * 100 : 100;
    document.getElementById('legitBar').style.width = legitPct + '%';
    document.getElementById('maliciousBar').style.width = (100 - legitPct) + '%';

    // Update attack stats
    if (s.attack.active) {
      const vol = Math.round(s.metrics.traffic);
      const pkts = Math.round(s.metrics.requests);
      const bots = Math.round(s.attack.bots * (s.attack.intensity / 100));
      this.updateAttackStats(vol, pkts, bots);
    }
  },

  clearRequests() {
    this.state.requests = [];
    document.getElementById('requestTableBody').innerHTML = '';
    document.getElementById('requestCount').textContent = '0 peticiones';
    document.getElementById('legitCount').textContent = '0';
    document.getElementById('maliciousCount').textContent = '0';
  },

  randomLegitIP() {
    const ranges = ['10.', '172.16.', '192.168.', '100.'];
    const r = ranges[Math.floor(Math.random() * ranges.length)];
    return r + Math.floor(Math.random() * 255) + '.' + Math.floor(Math.random() * 255);
  },
  randomMaliciousIP() {
    return Math.floor(Math.random() * 223) + '.' + Math.floor(Math.random() * 255) + '.' + Math.floor(Math.random() * 255) + '.' + Math.floor(Math.random() * 255);
  },
  randomIP() {
    return Math.floor(Math.random() * 255) + '.' + Math.floor(Math.random() * 255) + '.' + Math.floor(Math.random() * 255) + '.' + Math.floor(Math.random() * 255);
  },

  // ============ MODULE 6: ATTACK MAP ============
  initMap() {
    const mapEl = document.getElementById('attackMap');
    if (!mapEl || typeof L === 'undefined') return;
    this.map = L.map('attackMap', {
      center: [30, 20], zoom: 2,
      zoomControl: true,
      attributionControl: false
    });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 18
    }).addTo(this.map);

    // Target marker (server location)
    const targetIcon = L.divIcon({ className: 'target-marker', iconSize: [16, 16], iconAnchor: [8, 8] });
    L.marker([40.4168, -3.7038], { icon: targetIcon }).addTo(this.map).bindPopup('<b>Servidor Objetivo</b><br>Madrid, España');
  },

  distributeBots() {
    if (!this.map) return;
    this.clearBotDistribution();

    const botCount = this.state.attack.bots;
    const intensity = this.state.attack.intensity / 100;
    const targetLat = 40.4168, targetLng = -3.7038;

    // Distribute bots across locations
    const activeLocations = this.botLocations.filter(() => Math.random() < 0.7);
    activeLocations.forEach((loc, idx) => {
      if (idx === 0) {
        loc.bots = Math.round(botCount * 0.25);
      } else {
        loc.bots = Math.round(botCount * (0.05 + Math.random() * 0.1));
      }
      loc.bots = Math.max(1, loc.bots);
    });

    const totalDistributed = activeLocations.reduce((sum, l) => sum + l.bots, 0);
    // Scale to match total
    const scale = botCount / totalDistributed;
    activeLocations.forEach(l => { l.bots = Math.round(l.bots * scale); });

    // Create markers and lines
    activeLocations.forEach(loc => {
      const size = Math.min(20, 6 + Math.round(loc.bots / 15));
      const botIcon = L.divIcon({
        className: 'bot-marker active',
        iconSize: [size, size],
        iconAnchor: [size/2, size/2],
        html: `<div style="width:${size}px;height:${size}px;background:#ef4444;border:2px solid #fff;border-radius:50%;box-shadow:0 0 ${10+size}px rgba(239,68,68,0.6);"></div>`
      });

      const marker = L.marker([loc.lat, loc.lng], { icon: botIcon }).addTo(this.map);
      marker.bindPopup(`<b>${loc.city}, ${loc.country}</b><br>Bots: ${loc.bots}<br>Intensidad: ${Math.round(intensity * 100)}%`);
      this.mapMarkers.push(marker);

      // Connection line
      const latlngs = [
        [loc.lat, loc.lng],
        [targetLat, targetLng]
      ];
      const line = L.polyline(latlngs, {
        color: '#eab308',
        weight: 1.5,
        opacity: 0.3 + intensity * 0.5,
        dashArray: '5, 8'
      }).addTo(this.map);
      this.mapLines.push(line);
    });

    document.getElementById('mapBotCount').textContent = 'Bots: ' + botCount;
  },

  updateMapBots() {
    if (!this.map || !this.state.attack.active || this.state.attack.paused) return;
    this.mapMarkers.forEach(marker => {
      const el = marker.getElement();
      if (el) {
        const pulse = 0.5 + Math.random() * 0.5;
        el.style.animation = `marker-pulse ${pulse}s infinite`;
      }
    });
  },

  clearBotDistribution() {
    this.mapMarkers.forEach(m => this.map?.removeLayer(m));
    this.mapLines.forEach(l => this.map?.removeLayer(l));
    this.mapMarkers = [];
    this.mapLines = [];
    this.botLocations.forEach(l => l.bots = 0);
    document.getElementById('mapBotCount').textContent = 'Bots: 0';
  },

  // ============ MODULE 7: DETECTION ============
  detectAnomalies(m) {
    const s = this.state;
    let riskScore = 0;

    // Traffic score
    if (m.traffic > 1500) riskScore += 15;
    if (m.traffic > 2500) riskScore += 20;
    if (m.traffic > 4000) riskScore += 25;

    // Connection score
    if (m.connections > 1000) riskScore += 10;
    if (m.connections > 2000) riskScore += 20;

    // Latency score
    if (m.latency > 50) riskScore += 10;
    if (m.latency > 100) riskScore += 15;
    if (m.latency > 200) riskScore += 15;

    // Availability score (inverted)
    if (m.availability < 70) riskScore += 10;
    if (m.availability < 40) riskScore += 15;
    if (m.availability < 20) riskScore += 20;

    // CPU score
    if (m.cpu > 60) riskScore += 10;
    if (m.cpu > 80) riskScore += 10;

    // Attack active bonus
    if (s.attack.active && !s.attack.paused) {
      riskScore += 20;
    }

    riskScore = Math.min(100, riskScore);

    let level;
    if (riskScore < 20) level = 'low';
    else if (riskScore < 45) level = 'medium';
    else if (riskScore < 70) level = 'high';
    else level = 'critical';

    // Update UI
    const badge = document.getElementById('riskBadge');
    if (badge) {
      badge.className = 'risk-badge ' + level;
      const icons = { low: 'shield', medium: 'shield-exclamation', high: 'exclamation-triangle', critical: 'exclamation-octagon' };
      badge.innerHTML = '<i class="bi bi-' + icons[level] + '"></i> ' + level.toUpperCase();
    }

    // Update detection metrics
    const detectTraffic = Math.min(100, Math.round((m.traffic / 5000) * 100));
    const detectConns = Math.min(100, Math.round((m.connections / 3000) * 100));
    const detectRep = s.attack.active ? Math.min(100, Math.round(30 + s.attack.intensity * 0.6)) : Math.floor(Math.random() * 10);
    document.getElementById('detectTraffic').style.width = detectTraffic + '%';
    document.getElementById('detectConnections').style.width = detectConns + '%';
    document.getElementById('detectRepetitive').style.width = detectRep + '%';
    document.getElementById('detectTrafficVal').textContent = detectTraffic + '%';
    document.getElementById('detectConnectionsVal').textContent = detectConns + '%';
    document.getElementById('detectRepetitiveVal').textContent = detectRep + '%';

    // Risk meter
    const riskFill = document.getElementById('riskMeterFill');
    if (riskFill) {
      riskFill.style.width = riskScore + '%';
      if (riskScore < 30) riskFill.style.background = 'linear-gradient(90deg, #22c55e, #16a34a)';
      else if (riskScore < 55) riskFill.style.background = 'linear-gradient(90deg, #eab308, #d97706)';
      else if (riskScore < 75) riskFill.style.background = 'linear-gradient(90deg, #f97316, #ea580c)';
      else riskFill.style.background = 'linear-gradient(90deg, #ef4444, #dc2626)';
    }

    // Auto detect
    if (level === 'high' && !s.attack.detectionTime && s.attack.active) {
      s.attack.detectionTime = Math.round(s.attack.elapsed);
      this.logEvent('alert', '🔍 ATAQUE DETECTADO automáticamente (T+' + s.attack.detectionTime + 's)');
      this.detectionAlert('¡Ataque DDoS detectado! Nivel de riesgo: ALTO');
    }
    if (level === 'critical' && s.attack.detectionTime && !s.attack.mitigationTime) {
      this.logEvent('critical', '🚨 NIVEL CRÍTICO — Se requiere mitigación inmediata');
    }

    // Set risk level
    s.detection.riskLevel = level;
  },

  updateRiskMeter() {
    if (this.state.attack.active && !this.state.attack.paused) {
      const alerts = [
        { level: 'warning', msg: 'Incremento de tráfico sospechoso' },
        { level: 'warning', msg: 'Múltiples conexiones desde orígenes desconocidos' },
        { level: 'alert', msg: 'Patrón de ataque detectado en capa de aplicación' },
        { level: 'alert', msg: 'Tasa de error HTTP 5xx en aumento' },
        { level: 'critical', msg: '🌐 Red saturada — Ancho de banda al límite' }
      ];
      if (Math.random() < 0.3) {
        const idx = Math.min(alerts.length - 1, Math.floor((this.state.attack.elapsed / this.state.attack.duration) * alerts.length));
        const al = alerts[idx];
        this.detectionAlert(al.msg, al.level);
      }
    }
  },

  detectionAlert(message, level) {
    level = level || 'alert';
    const list = document.getElementById('alertsList');
    if (!list) return;
    const div = document.createElement('div');
    div.className = 'alert-item ' + level;
    const icons = { info: 'bi-info-circle', warning: 'bi-exclamation-circle', alert: 'bi-exclamation-triangle', critical: 'bi-bug' };
    div.innerHTML = '<i class="bi ' + (icons[level] || icons.alert) + '"></i> ' + message;
    list.insertBefore(div, list.firstChild);
    if (list.children.length > 20) list.removeChild(list.lastChild);

    if (level === 'alert' || level === 'critical') {
      this.logEvent(level, message);
    }
  },

  // ============ MODULE 8: MITIGATION ============
  toggleMitigation(type) {
    const m = this.state.mitigation;
    m[type] = !m[type];
    const btn = document.querySelector(`[data-mitigation="${type}"]`);
    btn?.classList.toggle('active');
    const statusEl = document.getElementById('mit' + type.charAt(0).toUpperCase() + type.slice(1));
    if (statusEl) {
      statusEl.textContent = m[type] ? 'Activado' : 'Desactivado';
    }

    const count = Object.values(m).filter(Boolean).length;
    document.getElementById('mitigationStatus').textContent = 'Protecciones: ' + count + '/5';
    document.getElementById('mitigationStatus').className = 'badge bg-' + (count >= 3 ? 'success' : count > 0 ? 'warning text-dark' : 'secondary');

    const names = {
      firewall: 'Firewall',
      rateLimiting: 'Rate Limiting',
      cdn: 'CDN',
      waf: 'WAF',
      loadBalancer: 'Balanceador de Carga'
    };

    if (m[type]) {
      this.logEvent('warning', '🛡 ' + names[type] + ' activado — Mitigación en curso');
      this.detectionAlert('🛡 ' + names[type] + ' activado', 'warning');

      if (this.state.attack.active && !this.state.attack.mitigationTime) {
        this.state.attack.mitigationTime = Math.round(this.state.attack.elapsed);
        this.logEvent('alert', '✅ Mitigación iniciada (T+' + this.state.attack.mitigationTime + 's)');
      }

      if (count >= 3 && this.state.attack.active) {
        this.logEvent('alert', '🛡 Múltiples capas de mitigación activas — Reduciendo impacto del ataque');
      }
    } else {
      this.logEvent('warning', names[type] + ' desactivado');
    }

    if (this.state.presentation.active && count >= 3) {
      this.presentationStep(6);
    }

    this.updateMitigationEffect();
  },

  updateMitigationEffect() {
    const mf = this.getMitigationFactor();
    const badge = document.getElementById('mitigationEffectBadge');
    if (badge) {
      if (mf === 0) badge.textContent = 'Sin mitigación activa';
      else if (mf < 0.4) badge.textContent = 'Protección parcial (' + Math.round(mf * 100) + '%)';
      else if (mf < 0.8) badge.textContent = 'Protección media (' + Math.round(mf * 100) + '%)';
      else badge.textContent = 'Protección alta (' + Math.round(mf * 100) + '%)';
      badge.className = 'badge bg-' + (mf >= 0.6 ? 'success' : mf > 0 ? 'warning text-dark' : 'secondary');
    }
  },

  // ============ MODULE 9: REPORTS ============
  generateReport() {
    const s = this.state.attack;
    const typeNames = {
      'http-flood': 'HTTP Flood', 'syn-flood': 'SYN Flood', 'udp-flood': 'UDP Flood'
    };

    const attackType = typeNames[s.type] || 'Ninguno';
    const duration = Math.round(s.elapsed) + 's';
    const bots = s.bots;
    const impact = s.historyMaxTraffic > 3000 ? 'Crítico' : s.historyMaxTraffic > 1500 ? 'Alto' : s.historyMaxTraffic > 1000 ? 'Medio' : 'Bajo';
    const detectionTime = s.detectionTime ? s.detectionTime + 's' : 'No detectado';
    const mitigationTime = s.mitigationTime ? s.mitigationTime + 's' : 'No mitigado';

    const endAvail = this.state.metrics.availability;
    const availStr = endAvail + '%' + (endAvail < 30 ? ' (Servicio caído)' : endAvail < 70 ? ' (Degradado)' : ' (Operacional)');

    const mNames = [];
    const mit = this.state.mitigation;
    if (mit.firewall) mNames.push('Firewall');
    if (mit.rateLimiting) mNames.push('Rate Limiting');
    if (mit.cdn) mNames.push('CDN');
    if (mit.waf) mNames.push('WAF');
    if (mit.loadBalancer) mNames.push('Balanceador');
    const mitigations = mNames.length > 0 ? mNames.join(', ') : 'Ninguna';

    document.getElementById('reportAttackType').textContent = attackType;
    document.getElementById('reportDuration').textContent = duration;
    document.getElementById('reportBots').textContent = bots;
    document.getElementById('reportImpact').textContent = impact + ' (Máx: ' + s.historyMaxTraffic + ' Mbps)';
    document.getElementById('reportDetectionTime').textContent = detectionTime;
    document.getElementById('reportMitigationTime').textContent = mitigationTime;
    document.getElementById('reportAvailability').textContent = availStr;
    document.getElementById('reportMitigations').textContent = mitigations;

    const conclusion = document.getElementById('reportConclusion');
    if (s.active) {
      conclusion.textContent = 'Simulación completada. Se recomienda revisar las estrategias de mitigación aplicadas.';
    } else {
      conclusion.textContent = 'Realiza una simulación para generar un reporte.';
    }
  },

  exportPDF() {
    const { jsPDF } = window.jspdf;
    if (!jsPDF) { this.logEvent('warning', 'Librería PDF no disponible'); return; }

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    // Title
    doc.setFillColor(10, 14, 26);
    doc.rect(0, 0, pageW, 40, 'F');
    doc.setTextColor(59, 130, 246);
    doc.setFontSize(20);
    doc.text('DDoS Cipriano\'s Lab', pageW / 2, 20, { align: 'center' });
    doc.setTextColor(232, 237, 245);
    doc.setFontSize(12);
    doc.text('Reporte de Simulación', pageW / 2, 30, { align: 'center' });

    let y = 50;
    doc.setTextColor(200, 200, 200);
    doc.setFontSize(10);

    const fields = [
      ['Tipo de ataque', document.getElementById('reportAttackType').textContent],
      ['Duración', document.getElementById('reportDuration').textContent],
      ['Bots simulados', document.getElementById('reportBots').textContent],
      ['Impacto máximo', document.getElementById('reportImpact').textContent],
      ['Tiempo detección', document.getElementById('reportDetectionTime').textContent],
      ['Tiempo mitigación', document.getElementById('reportMitigationTime').textContent],
      ['Disponibilidad final', document.getElementById('reportAvailability').textContent],
      ['Mitigaciones usadas', document.getElementById('reportMitigations').textContent]
    ];

    fields.forEach(([label, value]) => {
      doc.setTextColor(136, 153, 180);
      doc.text(label + ':', 20, y);
      doc.setTextColor(232, 237, 245);
      doc.text(value, 80, y);
      y += 8;
    });

    y += 10;
    doc.setTextColor(136, 153, 180);
    doc.setFontSize(9);
    const conclusion = document.getElementById('reportConclusion').textContent;
    const lines = doc.splitTextToSize(conclusion, pageW - 40);
    lines.forEach(line => {
      doc.text(line, 20, y);
      y += 5;
    });

    y += 10;
    doc.setFontSize(8);
    doc.setTextColor(90, 106, 133);
    doc.text('Generado el: ' + new Date().toLocaleString(), 20, y);
    doc.text('DDoS Cipriano\'s Lab v' + this.version + ' — Propósito educativo', 20, y + 4);

    doc.save('ddos-cipriano-reporte.pdf');
    this.logEvent('system', 'Reporte PDF exportado correctamente');
  },

  // ============ MODULE 10: PRESENTATION MODE ============
  togglePresentation() {
    const p = this.state.presentation;
    p.active = !p.active;

    if (p.active) {
      this.resetAttack();
      document.getElementById('btnPresentation').innerHTML = '<i class="bi bi-stop-circle"></i> Detener Demostración';
      document.getElementById('btnPresentation').className = 'btn btn-danger';
      document.getElementById('presPrev').disabled = true;
      document.getElementById('presNext').disabled = true;
      p.step = 0;
      this.presentationStep(0);
      // Start auto-sequence
      this.presentationTimer(0);
    } else {
      clearTimeout(p.timer);
      p.step = -1;
      document.getElementById('btnPresentation').innerHTML = '<i class="bi bi-play-circle"></i> Iniciar Demostración';
      document.getElementById('btnPresentation').className = 'btn btn-presentation';
      document.getElementById('presPrev').disabled = false;
      document.getElementById('presNext').disabled = false;
      this.resetAttack();
      this.presentationSlideDefault();
    }
  },

  presentationTimer(step) {
    if (!this.state.presentation.active) return;
    const delays = [0, 6000, 3000, 10000, 5000, 3000, 5000, 5000];
    const delay = delays[step] || 4000;
    this.state.presentation.timer = setTimeout(() => {
      if (this.state.presentation.active) {
        const nextStep = step + 1;
        if (nextStep <= 7) {
          this.presentationStep(nextStep);
          this.presentationTimer(nextStep);
        } else {
          this.logEvent('system', '🎓 Demostración educativa completada');
          this.togglePresentation();
        }
      }
    }, delay);
  },

  presentationStep(step) {
    const slide = document.getElementById('presentationSlide');
    const indicator = document.getElementById('presStepIndicator');
    this.state.presentation.step = step;
    if (indicator) indicator.textContent = 'Paso ' + step + ' / 7';

    const steps = [
      {
        icon: 'check-circle',
        title: 'Estado Normal',
        desc: 'El sistema opera con normalidad. El tráfico es legítimo, la latencia es baja y la disponibilidad es del 100%.',
        action: () => { this.resetAttack(); }
      },
      {
        icon: 'arrow-up-right-circle',
        title: 'Inicio del Ataque DDoS',
        desc: 'Se activa una simulación de ataque. Los bots comienzan a enviar solicitudes masivas al servidor objetivo desde múltiples ubicaciones geográficas.',
        action: () => {
          const types = ['http-flood', 'syn-flood', 'udp-flood'];
          this.selectAttack(types[Math.floor(Math.random() * 3)]);
          document.getElementById('botSlider').value = 200;
          document.getElementById('intensitySlider').value = 70;
          this.updateBotCount(200);
          this.updateIntensity(70);
          this.startAttack();
        }
      },
      {
        icon: 'exclamation-triangle',
        title: 'Saturación Progresiva',
        desc: 'El tráfico aumenta exponencialmente. El servidor comienza a saturarse: la latencia sube, la CPU y memoria se disparan. El servicio se degrada.',
        action: () => {}
      },
      {
        icon: 'x-circle',
        title: 'Caída del Servicio',
        desc: 'El servidor colapsa. La disponibilidad cae a niveles críticos. Los usuarios reciben errores 503 y 504. El servicio queda no disponible.',
        action: () => {}
      },
      {
        icon: 'search',
        title: 'Detección del Ataque',
        desc: 'El motor de detección identifica el patrón anómalo: picos de tráfico, conexiones excesivas y solicitudes repetitivas. Nivel de riesgo: CRÍTICO.',
        action: () => { this.logEvent('alert', '🔍 FASE DE DETECCIÓN — Patrón de ataque identificado'); }
      },
      {
        icon: 'shield-lock',
        title: 'Mitigación',
        desc: 'Se activan las protecciones: Firewall, Rate Limiting, CDN, WAF y Balanceador. El tráfico malicioso comienza a ser filtrado.',
        action: () => {
          const mitigations = ['firewall', 'rateLimiting', 'cdn', 'waf', 'loadBalancer'];
          mitigations.forEach((m, i) => {
            setTimeout(() => {
              if (!this.state.mitigation[m]) this.toggleMitigation(m);
            }, i * 800);
          });
        }
      },
      {
        icon: 'arrow-counterclockwise',
        title: 'Recuperación del Servicio',
        desc: 'Gracias a las mitigaciones, el tráfico malicioso se reduce drásticamente. La disponibilidad se recupera progresivamente. El servicio vuelve a la normalidad.',
        action: () => {}
      }
    ];

    const s = steps[step];
    if (!s) return;

    // Run action
    if (s.action) s.action();

    const expDiv = document.createElement('div');
    expDiv.className = 'presentation-explanation';
    expDiv.innerHTML = `<strong>📘 Explicación:</strong> ${s.desc}`;

    slide.innerHTML = `
      <div class="presentation-icon"><i class="bi bi-${s.icon}"></i></div>
      <h3>${s.title}</h3>
      <p class="text-muted">Paso ${step} de 7 — Demostración Educativa</p>
      <div class="presentation-controls">
        <button class="btn btn-outline-light btn-sm" onclick="App.presentationPrev()" ${step === 0 ? 'disabled' : ''}><i class="bi bi-skip-backward"></i> Anterior</button>
        <span id="presStepIndicator">Paso ${step} / 7</span>
        <button class="btn btn-outline-light btn-sm" onclick="App.presentationNext()" ${step >= 6 ? 'disabled' : ''}>Siguiente <i class="bi bi-skip-forward"></i></button>
      </div>
    `;
    slide.appendChild(expDiv);

    this.logEvent('system', '🎓 Demostración: ' + s.title);
  },

  presentationNext() {
    if (this.state.presentation.step < 6) {
      clearTimeout(this.state.presentation.timer);
      this.presentationStep(this.state.presentation.step + 1);
      this.presentationTimer(this.state.presentation.step);
    }
  },
  presentationPrev() {
    if (this.state.presentation.step > 0) {
      clearTimeout(this.state.presentation.timer);
      this.resetAttack();
      this.presentationStep(this.state.presentation.step - 1);
      this.presentationTimer(this.state.presentation.step);
    }
  },
  presentationSlideDefault() {
    const slide = document.getElementById('presentationSlide');
    slide.innerHTML = `
      <div class="presentation-icon"><i class="bi bi-easel"></i></div>
      <h3>DDoS Cipriano's Lab</h3>
      <p class="text-muted">Plataforma educativa para la simulación visual de ataques DDoS</p>
      <div class="presentation-controls">
        <button class="btn btn-outline-light btn-sm" onclick="App.presentationPrev()" disabled><i class="bi bi-skip-backward"></i> Anterior</button>
        <span id="presStepIndicator">Paso 0 / 7</span>
        <button class="btn btn-outline-light btn-sm" onclick="App.presentationNext()">Siguiente <i class="bi bi-skip-forward"></i></button>
      </div>
    `;
  },

  // ============ UPTIME ============
  updateUptime() {
    const u = this.state.uptime;
    const h = Math.floor(u / 3600);
    const m = Math.floor((u % 3600) / 60);
    const s = u % 60;
    document.getElementById('uptime').textContent =
      String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  },

  updateUI() {
    // Initial updates
    this.updateUptime();
    setTimeout(() => this.logEvent('info', 'Tráfico base establecido: ' + this.state.metrics.traffic + ' Mbps'), 500);

    // Update report
    setInterval(() => {
      if (this.state.attack.active) this.generateReport();
    }, 5000);
  }
};

// Global function wrappers
function selectAttack(t) { App.selectAttack(t); }
function updateBotCount(v) { App.updateBotCount(v); }
function updateIntensity(v) { App.updateIntensity(v); }
function updateDuration(v) { App.updateDuration(v); }
function startAttack() { App.startAttack(); }
function pauseAttack() { App.pauseAttack(); }
function resetAttack() { App.resetAttack(); }
function randomAttack() { App.randomAttack(); }
function clearEvents() { App.clearEvents(); }
function clearRequests() { App.clearRequests(); }
function toggleMitigation(t) { App.toggleMitigation(t); }
function exportPDF() { App.exportPDF(); }
function togglePresentation() { App.togglePresentation(); }
function presentationPrev() { App.presentationPrev(); }
function presentationNext() { App.presentationNext(); }

// Init on load
document.addEventListener('DOMContentLoaded', () => App.init());
