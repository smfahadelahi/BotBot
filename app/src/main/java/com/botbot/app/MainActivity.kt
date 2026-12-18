package com.botbot.app

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(
            TextView(this).apply {
                setText(R.string.welcome_message)
                textSize = 24f
                gravity = android.view.Gravity.CENTER
            },
        )
    }
}
