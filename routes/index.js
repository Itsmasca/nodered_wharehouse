var express = require('express');
var router = express.Router();

router.get('/', function(req, res, next) {
  res.render('index', { title: 'Express' });
});

//get
router.get('/metricks/pickrate/:station/:minutes', function(req, res, next) {
  // Aquí puedes agregar la lógica para las métricas si necesitas
  res.json({
    message: 'Metrics endpoint',
    station: req.params.station,
    minutes: req.params.minutes
  });
});

module.exports = router;
