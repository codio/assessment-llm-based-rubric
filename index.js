(function (){
  let assessmentOptions = null
  let assessment = null
  let processing = false
  let reviewMode = false
  let currentData = null
  let evaluationsToApply

  const updateProcessing = (status) => {
    processing = status
    refreshResultAndFooter()
  }

  const applyStateInitial = (data) => {
    const {state, result, ...dataWithoutState} = data
    assessment = dataWithoutState.assessment
    assessmentOptions = dataWithoutState.options
    evaluationsToApply = result?.status?.evaluations || []

    render()
  }

  const isEvaluationsChanged = (data) => {
    const evaluationsJson = (res) => {
      return JSON.stringify(res?.status?.evaluations || [])
    }
    return evaluationsJson(currentData?.result) !== evaluationsJson(data?.result)
  }

  const applyState = (data) => {
    console.log('assessment iframe applyState', data)
    const isEvalChanged = isEvaluationsChanged(data)
    currentData = data
    if (!assessment) {
      applyStateInitial(data)
      return
    }
    if (isEvalChanged) {
      evaluationsToApply = currentData?.result?.status?.evaluations
      updateReviewMode(false, true)
    }
    updateCheckButtonText()
    refreshResultAndFooter()
    renderGuidance()
  }

  const onCheck = (event) => {
    event.preventDefault()
    updateProcessing(true)

    window.codioAssessmentsHelper.send(
      window.codioAssessmentsHelper.METHODS.SUBMIT_ANSWER
    )
  }

  const onUnblock = (event) => {
    event.preventDefault()
    codioAssessmentsHelper.send(window.codioAssessmentsHelper.METHODS.UNBLOCK)
  }

  const onReset = (event) => {
    event.preventDefault()
    codioAssessmentsHelper.send(window.codioAssessmentsHelper.METHODS.RESET)
  }

  const renderContent = () => {
    $('.instructions-text').html(assessment.source.settings.instructions)
  }

  const updateVisibility = (el, visible) => {
    visible ? el.removeClass('hide') : el.addClass('hide')
  }

  const updateFooterButtons = () => {
    const assessmentState = getAssessmentState()
    const {teacherInStudentsProject, showModify, isDisabled, canAnswerAgain, answered} = assessmentState

    const checkVisibility = !showModify && assessmentOptions.useSubmitButtons
    const checkBtn = $('.check-button')
    updateVisibility(checkBtn, checkVisibility)
    checkBtn.prop('disabled', isDisabled)

    const unblockVisibility = !teacherInStudentsProject && showModify
    updateVisibility($('.unblock-button'), unblockVisibility)

    const resetVisibility = !showModify && answered && assessmentOptions.owner && !canAnswerAgain
    updateVisibility($('.reset-button'), resetVisibility)

    const editVisibility = teacherInStudentsProject && !processing && !assessmentState.isPending
    updateVisibility($('.edit-button'), editVisibility)
  }

  const updateCheckButtonText = () => {
    const footerContainer = $('.codio-assessment-footer')
    const {result} = currentData || {}
    const caption = window.codioAssessmentsHelper.getButtonCaption(
      assessmentOptions,
      assessment.source.maxAttemptsCount,
      result?.usedAttempts || 0
    )
    footerContainer.find('.check-button').html(caption)
  }

  const updateReviewMode = (flag, skipResultRedraw) => {
    reviewMode = flag
    const footerContainer = $('.codio-assessment-footer')
    footerContainer.find('.edit-button').html(reviewMode ? 'Exit Review Mode' : 'Review Mode')
    !skipResultRedraw && refreshResultAndFooter()
  }

  const renderGuidance = () => {
    const guidanceBlock = $('.codio-assessment-guidance-block')
    guidanceBlock.empty()
    const assessmentState = getAssessmentState()
    const {result} = currentData || {}
    const guidance = window.codioAssessmentsHelper.calculateGuidance(
      !assessmentOptions.eduStartedAssignment,
      assessmentOptions.showAsTeacher,
      assessmentState.answered,
      assessment.source,
      result ?
        {
          answerGuidance: result.guidance,
          answerPoints: result.points,
          attemptsCount: result.usedAttempts,
          passed: result.state === window.codioAssessmentsHelper.States.PASS,
          isCompletedAndReleased: window.codioAssessmentsHelper.calculateCompletedAndReleased(
            assessmentOptions.eduStartedAssignment
          )
        } : {}
    )
    if (guidance) {
      const guidanceContainer = $('<div class="codio-assessment-guidance-container" />')
      const guidanceText = $('<div class="codio-assessment-guidance-text">').html(guidance)
      guidanceContainer.append(guidanceText)
      guidanceBlock.append(guidanceContainer)
    }
  }

  const getFeedbackContainer = () => {
    const container = $('<div class="codio-assessment-feedback-container" />')
    container.attr('aria-label', `Scrollable feedback ${assessment.source.showName ? assessment.source.name : ''}`)
    return container
  }

  const renderTeacherEvaluationContent = (evaluation) => {
    const container = $('<div class="codio-assessment-llm-evaluation">')
    const scoreContainer = $('<div class="codio-assessment-llm-evaluation-score">')
    const scoreInput = $('<input class="codio-assessment-llm-evaluation-score-input" type="checkbox" />')
    scoreInput.prop('checked', evaluation?.points > 0)
    scoreContainer.append(scoreInput)
    container.append(scoreContainer)
    const infoContainer = $('<div class="codio-assessment-llm-evaluation-info">')
    const title = $('<div class="codio-assessment-llm-evaluation-title">')
    title.html(evaluation?.title || '')
    infoContainer.append(title)
    const feedback = $('<div class="codio-assessment-llm-evaluation-feedback">')
    const feedbackTa = $('<textarea class="codio-assessment-llm-evaluation-feedback-textarea"></textarea>')
    feedbackTa.val(evaluation.feedback || '')
    infoContainer.append(feedback)
    container.append(infoContainer)
    return container
  }

  const collectEvaluations = () => {
    const cloned = structuredClone(currentData?.result?.status?.evaluations || [])
    const evaluationEls = $('.codio-assessment-llm-evaluation')
    evaluationEls.each((index, el) => {
      const scoreInput = $(el).find('.codio-assessment-llm-evaluation-score-input')
      const feedbackTa = $(el).find('.codio-assessment-llm-evaluation-feedback-textarea')
      cloned[index].points = scoreInput.prop('checked') ? (assessment.source.llmRubrics[index]?.points || 0) : 0
      cloned[index].feedback = feedbackTa.val()
    })
    return cloned
  }

  const onApplyGrade = (event) => {
    event.preventDefault()
    const evaluations = collectEvaluations()
    codioAssessmentsHelper.send(window.codioAssessmentsHelper.METHODS.APPLY_GRADE, {
      evaluations
    })
  }

  const renderTeacherEvaluationsContent = () => {
    const result = currentData?.result
    const evaluations = result?.status?.evaluations || []
    const container = $('<div class="codio-assessment-llm-evaluations-container codio-assessment-llm-evaluations-teacher">')
    evaluations.forEach((evaluation) => {
      container.append(renderTeacherEvaluationContent(evaluation))
    })
    const actionsContainer = $('<div class="codio-assessment-llm-evaluations-actions"></div>')
    const applyButton = $('<button class="codio-assessment-llm-apply-btn codio-assessment-button">Apply Grade</button>')
    applyButton.on('click', onApplyGrade)
    actionsContainer.append(applyButton)
    container.append(actionsContainer)

    return container
  }

  const renderStudentEvaluationContent = (evaluation) => {
    const result = currentData?.result
    const pending = result?.status?.pending
    const container = $('<div class="codio-assessment-llm-evaluation">')
    const infoContainer = $('<div class="codio-assessment-llm-evaluation-info">')
    const title = $('<div class="codio-assessment-llm-evaluation-title">')
    title.html(evaluation.title)
    infoContainer.append(title)
    const points = $('<div class="codio-assessment-llm-evaluation-points">')
    const status = evaluation.points > 0 ? 'success' : 'error'
    points.addClass(`codio-assessment-result-${status}-text`)
    points.html(evaluation.points)
    infoContainer.append(points)
    const feedback = $('<div class="codio-assessment-llm-evaluation-feedback">')
    feedback.html(pending ? '' : evaluation.feedback)
    infoContainer.append(feedback)
    container.append(infoContainer)
    return container
  }

  const renderStudentEvaluationsContent = () => {
    const result = currentData?.result
    const evaluations = result?.status?.evaluations || []
    const container = $('<div class="codio-assessment-llm-evaluations-container codio-assessment-llm-evaluations-student">')
    evaluations.forEach(evaluation => {
      container.append(renderStudentEvaluationContent(evaluation))
    })
    return container
  }

  const getPendingContent = () => {
    const {isPending, isInProgress, teacherInStudentsProject} = getAssessmentState()
    if (!isPending || isInProgress) {
      return null
    }
    const container = $('<div class="codio-assessment-preliminary-results-container">')
    container.append('<h6>These are preliminary results.</h6>')
    const text = !teacherInStudentsProject ? 'Final results will be available after your instructor reviews your submission.' :
      'Please review the AI-generated feedback and finalize student grades by checking the boxes for passing test cases.'
    const info = $('<div class="codio-assessment-preliminary-results-info">')
    info.html(text)
    container.append(info)
    return container
  }

  const renderOutput = () => {
    const {teacherInStudentsProject, isPending} = getAssessmentState()
    const result = currentData?.result
    if (result?.state === window.codioAssessmentsHelper.States.RESET) {
      return
    }
    let content = null
    const isStateProgress = result?.state === window.codioAssessmentsHelper.States.PROGRESS
    if (isStateProgress) {
      content = result.output || ''
    } else if (result?.status?.evaluations) {
      content = teacherInStudentsProject && (isPending || reviewMode) ?
        renderTeacherEvaluationsContent() :
        renderStudentEvaluationsContent()
    }
    const outputEl = $('<div class="hide"/>')
    const pendingContent = getPendingContent()
    const feedbackContainer = getFeedbackContainer()
    pendingContent && feedbackContainer.append(pendingContent)
    content && feedbackContainer.append(content)
    outputEl.append(feedbackContainer)
    outputEl.removeClass('hide')
    return outputEl
  }

  const renderResult = () => {
    const {isPending, isInProgress} = getAssessmentState()
    const resultBlock = $('.codio-assessment-results-block')
    resultBlock.empty()
    const result = currentData?.result
    if (!result) {
      return
    }
    const state = isInProgress ? window.codioAssessmentsHelper.States.PROGRESS :
      isPending ? '' : result?.state
    const resultEl = $(`<div class="codio-assessment-result codio-assessment-block--topLeftArrow ${state}"></div>`)

    if (state) {
      const assessmentStatus = window.codioAssessmentsHelper.getAssessmentResultStatus(
        assessment.source, result, processing
      )
      const iconStr = window.codioAssessmentsHelper.getIconByResultStatus(assessmentStatus)
      const iconEl = $(iconStr).addClass(`codio-assessment-result-status-icon ${assessmentStatus}`)
      const iconContainer = $('<div class="codio-assessment-result-icon-container"></div>')
      iconContainer.append(iconEl)
      resultEl.append(iconContainer)
    }
    const resultInfoContainer = $('<div class="codio-assessment-result-result-info-container"></div>')

    if (result?.timestamp) {
      const timestamp = new Date(result.timestamp).toLocaleString()
      const timestampEl = $(`
<div class="codio-assessment-last-run">LAST RUN&nbsp;
<span class="codio-assessment-last-run-time">on ${timestamp}</span>
</div>
`)
      resultInfoContainer.append(timestampEl)
    }
    const output = renderOutput()
    output && resultInfoContainer.append(output)
    resultEl.append(resultInfoContainer)

    resultBlock.append(resultEl)
  }

  const getAssessmentState = () => {
    const result = currentData ? currentData.result : null
    const answered = !!result
    const usedAttempts = result?.usedAttempts || 0
    const canAnswerAgain = !assessment.source.maxAttemptsCount || usedAttempts < assessment.source.maxAttemptsCount
    const showModify = assessmentOptions.showUnblock && (!answered || canAnswerAgain)
    const isDisabled = processing ||
      assessmentOptions.isDisabled ||
      result?.state === window.codioAssessmentsHelper.States.PROGRESS ||
      answered && !canAnswerAgain
    const teacherInStudentsProject = assessmentOptions.showAsTeacher && !assessmentOptions.owner

    return {
      isDisabled,
      answered,
      usedAttempts,
      canAnswerAgain,
      showModify,
      teacherInStudentsProject,
      isInProgress: processing || result?.state === window.codioAssessmentsHelper.States.PROGRESS,
      isPending: !!result.status?.pending
    }
  }

  const refreshResultAndFooter = () => {
    if (!assessment) {
      return
    }
    renderResult()
    updateFooterButtons()
  }

  const bindEvents = () => {
    $('.check-button').on('click', onCheck)
    $('.unblock-button').on('click', onUnblock)
    $('.reset-button').on('click', onReset)
    $('.edit-button').on('click', () => updateReviewMode(!reviewMode))

    window.codioAssessmentsHelper.addBodyHeightListener()
  }

  const render = () => {
    const container = $('.codio-assessment')
    const nameEl = container.find('.codio-assessment-name')
    assessment.source.showName ? nameEl.text(assessment.source.name) : nameEl.remove()
    renderContent()
    updateCheckButtonText()
    updateReviewMode(false)
    renderGuidance()
    refreshResultAndFooter()
    bindEvents()
    container.removeClass('hide')
  }

  const processMessage = (jsonData) => {
    try {
      const {method, data} = JSON.parse(jsonData)
      console.log('assessment iframe processMessage', jsonData, method, data)
      switch (method) {
        case window.codioAssessmentsHelper.METHODS.GET_STYLES_RESPONSE:
          window.codioAssessmentsHelper.addStyle(data.css)
          break
        case window.codioAssessmentsHelper.METHODS.GET_STATE_RESPONSE:
          updateProcessing(false)
          applyState(data)
          break
        case window.codioAssessmentsHelper.METHODS.CALLBACK: {
          window.codioAssessmentsHelper.processCallback(data)
          break
        }
      }
    } catch {}
  }

  window.addEventListener('load', () => {
    window.codioAssessmentsHelper.registerMessageListener(processMessage)
    window.codioAssessmentsHelper.send(window.codioAssessmentsHelper.METHODS.GET_STATE)
    window.codioAssessmentsHelper.send(window.codioAssessmentsHelper.METHODS.GET_STYLES)
  })
})()
