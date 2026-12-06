"use strict";

const kunnaService = require("../services/kunna.service");
const sampleService = require("../services/sample.service");

function health(req, res) {
  res.status(200).json({
    status: "ok",
    service: "acquisition-service"
  });
}

async function createSample(req, res) {
  try {
    const sampleData = await kunnaService.acquireSample();
    const sample = await sampleService.saveSample(sampleData);

    res.status(201).json({
      dataId: sample._id,
      features: sample.features,
      featureCount: sample.featureCount,
      createdAt: sample.createdAt
    });
  } catch (error) {
    console.error("Error en POST /samples:", error);
    res.status(500).json({
      message: "Internal server error"
    });
  }
}

module.exports = {
  health,
  createSample
};