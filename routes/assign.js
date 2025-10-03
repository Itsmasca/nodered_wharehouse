var express = require('express');
var { MongoClient, ObjectId } = require('mongodb');
var router = express.Router();

// MongoDB connection
const MONGODB_URI = 'mongodb://localhost:27017';
const DATABASE_NAME = 'Wharehouse';
const COLLECTION_NAME =  'Station1';

let db;
let tasksCollection;

// Connect to MongoDB
MongoClient.connect(MONGODB_URI, { useUnifiedTopology: true })
  .then(client => {
    console.log('Connected to MongoDB');
    db = client.db(DATABASE_NAME);
    tasksCollection = db.collection(COLLECTION_NAME);
  })
  .catch(error => {
    console.error('MongoDB connection error:', error);
  });

router.get('/', function(req, res, next) {
  res.render('index', { title: 'Express' });
});

// POST endpoint to create a new task
router.post('/create', async function(req, res, next) {
    try {
        const { action, workerId, station, sku, qty} = req.body;
        
        // Validate required fields
        if (!action || !workerId || !station || !sku || !qty && !qty > 0) {
            return res.status(400).json({
                error: 'Missing required fields: action, workerId, station, sku, qty are required'
            });
        }
        
        // Check if MongoDB is connected
        if (!tasksCollection) {
            return res.status(500).json({
                error: 'Database not connected'
            });
        }
        
        const currentTime = new Date().toISOString();
        
        // Create new task
        const newTask = {
            action: "assign",
            workerId: workerId,
            station: station,
            sku: sku,
            qty: qty,
            status: 'assigned',
            assignedAt: currentTime,
            finishedAt: null,
        };
        
        // Insert task into MongoDB
        const result = await tasksCollection.insertOne(newTask);
        
        // Add the generated _id to the response
        newTask._id = result.insertedId;
        
        // Return the created task
        res.status(201).json({
            message: 'Task created successfully',
            task: newTask
        });
        
    } catch (error) {
        console.error('Error creating task:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

// POST endpoint to update task status to done
router.post('/done', async function(req, res, next) {
    try {
        const { _id } = req.body;
        
        // Validate required field
        if (!_id) {
            return res.status(400).json({
                error: 'Missing required field: _id is required'
            });
        }
        
        // Check if MongoDB is connected
        if (!tasksCollection) {
            return res.status(500).json({
                error: 'Database not connected'
            });
        }
        
        // Convert string _id to ObjectId
        let objectId;
        try {
            objectId = new ObjectId(_id);
        } catch (error) {
            return res.status(400).json({
                error: 'Invalid _id format'
            });
        }
        //see if its mongo the _id exist and task.statis is assign
        const task = await tasksCollection.findOne({ _id: objectId });
        if (!task) {
            return res.status(404).json({
                error: 'Task not found',
                _id: _id
            });
        }
        if (task.status !== 'assigned') {
            return res.status(400).json({
                error: 'Task is not assigned',
                _id: _id
            });
        }
        // Find and update the task
        const result = await tasksCollection.findOneAndUpdate(
            { _id: objectId },
            { 
                $set: { 
                    status: 'done',
                    finishedAt: new Date().toISOString(),
                    updatedAt: new Date()
                }
            },
            { returnDocument: 'after' }
        );
        
        if (!result) {
            return res.status(404).json({
                error: 'Task not found',
                _id: _id
            });
        }
        
        // Return updated task
        res.json({
            message: 'Task marked as done',
            task: result
        });
        
    } catch (error) {
        console.error('Error updating task:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

// GET endpoint to retrieve all tasks
router.get('/tasks', async function(req, res, next) {
    try {
        // Check if MongoDB is connected
        if (!tasksCollection) {
            return res.status(500).json({
                error: 'Database not connected'
            });
        }
        
        const tasks = await tasksCollection.find({}).toArray();
        
        res.json({
            tasks: tasks,
            count: tasks.length
        });
    } catch (error) {
        console.error('Error fetching tasks:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

// GET endpoint to retrieve a specific task by _id
router.get('/tasks/:_id', async function(req, res, next) {
    try {
        const _id = req.params._id;
        
        // Check if MongoDB is connected
        if (!tasksCollection) {
            return res.status(500).json({
                error: 'Database not connected'
            });
        }
        
        // Convert string _id to ObjectId
        let objectId;
        try {
            objectId = new ObjectId(_id);
        } catch (error) {
            return res.status(400).json({
                error: 'Invalid _id format'
            });
        }
        
        const task = await tasksCollection.findOne({ _id: objectId });
        
        if (!task) {
            return res.status(404).json({
                error: 'Task not found',
                _id: _id
            });
        }
        
        res.json({ task: task });
    } catch (error) {
        console.error('Error fetching task:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

// GET endpoint for metrics with station and minutes query params
router.get('/metrics', async function(req, res, next) {
    try {
        const { station, minutes } = req.query;
        
        // Validate required query parameters
        if (!station) {
            return res.status(400).json({
                error: 'Missing required query parameter: station'
            });
        }
        
        if (!minutes) {
            return res.status(400).json({
                error: 'Missing required query parameter: minutes'
            });
        }
        
        // Validate minutes is a valid number
        const minutesNum = parseInt(minutes);
        if (isNaN(minutesNum) || minutesNum <= 0) {
            return res.status(400).json({
                error: 'Invalid minutes parameter: must be a positive number'
            });
        }
        
        // Check if MongoDB is connected
        if (!tasksCollection) {
            return res.status(500).json({
                error: 'Database not connected'
            });
        }
        
        // Calculate time range
        const now = new Date();
        const startTime = new Date(now.getTime() - (minutesNum * 60 * 1000));
        
        // Query tasks for the specific station within the time range
        const tasks = await tasksCollection.find({
            station: station,
            assignedAt: {
                $gte: startTime.toISOString(),
                $lte: now.toISOString()
            }
        }).toArray();
        
        // Check if any tasks were found
        if (tasks.length === 0) {
            return res.status(404).json({
                error: 'No tasks found',
                message: `No tasks found for station '${station}' in the last ${minutes} minutes`,
                station: station,
                minutes: minutesNum,
                timeRange: {
                    from: startTime.toISOString(),
                    to: now.toISOString()
                }
            });
        }
        
        // Calculate metrics
        const totalTasks = tasks.length;
        const completedTasks = tasks.filter(task => task.status === 'done').length;
        const assignedTasks = tasks.filter(task => task.status === 'assigned').length;
        const completionRate = totalTasks > 0 ? (completedTasks / totalTasks * 100).toFixed(2) : 0;
        
        // Calculate total quantity processed
        const totalQty = tasks.reduce((sum, task) => sum + (task.qty || 0), 0);
        const completedQty = tasks
            .filter(task => task.status === 'done')
            .reduce((sum, task) => sum + (task.qty || 0), 0);
        
        // Calculate average processing time for completed tasks
        const completedTasksWithTime = tasks.filter(task => 
            task.status === 'done' && task.assignedAt && task.finishedAt
        );
        
        let avgProcessingTime = 0;
        if (completedTasksWithTime.length > 0) {
            const totalProcessingTime = completedTasksWithTime.reduce((sum, task) => {
                const assigned = new Date(task.assignedAt);
                const finished = new Date(task.finishedAt);
                return sum + (finished - assigned);
            }, 0);
            avgProcessingTime = Math.round(totalProcessingTime / completedTasksWithTime.length / 1000); // in seconds
        }
        
        // Prepare response
        const metrics = {
            station: station,
            timeRange: {
                minutes: minutesNum,
                from: startTime.toISOString(),
                to: now.toISOString()
            },
            summary: {
                totalTasks: totalTasks,
                completedTasks: completedTasks,
                assignedTasks: assignedTasks,
                completionRate: `${completionRate}%`
            },
            quantity: {
                totalQty: totalQty,
                completedQty: completedQty,
                remainingQty: totalQty - completedQty
            },
            performance: {
                avgProcessingTimeSeconds: avgProcessingTime,
                tasksPerMinute: (totalTasks / minutesNum).toFixed(2),
                completedTasksPerMinute: (completedTasks / minutesNum).toFixed(2)
            },
            tasks: tasks.map(task => ({
                _id: task._id,
                action: task.action,
                workerId: task.workerId,
                sku: task.sku,
                qty: task.qty,
                status: task.status,
                assignedAt: task.assignedAt,
                finishedAt: task.finishedAt
            }))
        };
        
        res.json({
            success: true,
            message: `Metrics retrieved successfully for station '${station}'`,
            metrics: metrics
        });
        
    } catch (error) {
        console.error('Error fetching metrics:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

module.exports = router;
