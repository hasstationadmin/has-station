module.exports = {
  apps: [{
    name: 'has-station',
    cwd: '/var/www/has-station',
    script: 'server/station.js',
    node_args: '--env-file=/etc/has-station/app.env',
    instances: 1,
    exec_mode: 'fork',
    env: { NODE_ENV: 'production' },
    max_memory_restart: '400M',
    restart_delay: 3000,
    time: true,
  }],
};
