module.exports = {
  apps: [{
    name: 'has-station',
    cwd: '/var/www/has-station',
    script: 'server/station.js',
    node_args: '--env-file=/etc/has-station/app.env --max-old-space-size=1024',
    instances: 1,
    exec_mode: 'fork',
    env: { NODE_ENV: 'production' },
    // Workbook processing needs RSS headroom above the bounded V8 heap.
    max_memory_restart: '1536M',
    restart_delay: 3000,
    time: true,
  }],
};

