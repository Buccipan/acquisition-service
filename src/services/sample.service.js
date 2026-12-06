"use strict";

const Sample = require("../models/sample.model");

async function saveSample(sampleData) {
  const sample = await Sample.create(sampleData);
  return sample;
}

module.exports = {
  saveSample
};